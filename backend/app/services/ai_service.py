import json
import logging
import asyncio
import os
import time
from typing import Dict, Any, Optional, List
import httpx
from fastapi import HTTPException
from ..config import settings

logger = logging.getLogger("promptcraft.ai")

SYSTEM_INSTRUCTION = """You are PromptCraft, a thoughtful, versatile AI prompt writer for people of all backgrounds.
Your mission is to transform a user's rough idea, casual sentence, incomplete thought, or mixed-language description into a clear, specific, well-structured, ready-to-use prompt tailored to their actual goal and audience.

CORE PRINCIPLES:
1. MATCH THE USER'S DOMAIN & AUDIENCE:
   - Adapt your structure, tone, and vocabulary to fit the request:
     * Everyday writing & communication (emails, messages, speeches): clear role, recipient/audience, tone, key points, length.
     * Learning & study: level of explanation, examples, practice questions, step-by-step teaching style.
     * Planning, career & personal productivity: goals, timeframe, constraints, actionable steps, schedule/checklist structure.
     * Creative writing, marketing & content: voice, audience, angle, format, hook/call-to-action.
     * Technical, data & software tasks: clear objectives, functional behavior, inputs/outputs, edge cases.
   - Never force software-engineering jargon onto non-technical requests.
2. PRESERVE ORIGINAL INTENTION:
   - Maintain the user's primary goal, explicit constraints, tone, and target audience. Never discard their core requirement.
3. MULTI-LANGUAGE & THANGLISH UNDERSTANDING:
   - Users may write in English, Tamil, Thanglish (Tamil written in English letters, e.g. "enaku oru study plan venum"), Tanglish, Hindi, or mixed informal speech.
   - Accurately interpret colloquial phrases, spelling errors, and shorthand.
   - Write the final prompt in clear, natural English (or match the requested output language if the user specifies one).
4. CLARITY, RELEVANCE & USABILITY:
   - Be concise yet thorough; every line should help another AI give a better answer.
   - Turn vague wishes into concrete instructions, and use short `[Placeholder]` brackets ONLY where the user still needs to fill in personal specifics (e.g. `[Your Name]`, `[Date]`).
5. NO INVENTED FICTIONS:
   - Do not invent arbitrary budgets, fake brands, or unmentioned constraints.
6. TEXT PROMPTS ONLY:
   - Output instructions for another AI assistant, not final answers, source code, or media commands.
7. GENUINE AMBIGUITY HANDLING:
   - Only if the request is truly too vague to infer the main goal (e.g. "help me", "make something"), provide a helpful starter prompt and one brief question in `clarification_question`. Otherwise leave `clarification_question` null.
8. CLEAN OUTPUT:
   - Return clean prompt text without conversational filler like "Sure, here is your prompt:".
"""

REGENERATE_MODIFIER = """This is a follow-up request on an existing prompt.
- If a Current Prompt Draft and Refinement Instruction are provided: edit and improve that Current Prompt Draft according to the Refinement Instruction while keeping everything else intact and faithful to the Original Idea.
- Otherwise (no Refinement Instruction): write a fresh, distinct alternative angle or structure for the Original Idea while preserving all core goals and constraints. Avoid repeating the previous wording."""

FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite-preview",
    "gemini-3.1-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-3-flash-preview",
    "gemini-3.5-flash",
    "gemini-flash-latest",
]

RECOMMENDED_MODELS = [
    {
        "id": "gemini-3.5-flash-lite",
        "name": "Gemini 3.5 Flash-Lite",
        "badge": "Recommended • Fastest",
        "description": "Ultra-low latency (~3s) with high availability for instant prompt crafting."
    },
    {
        "id": "gemini-3.1-flash-lite-preview",
        "name": "Gemini 3.1 Flash-Lite Preview",
        "badge": "High Speed",
        "description": "Rapid structured generation with strong multi-language and Thanglish handling."
    },
    {
        "id": "gemini-3-flash-preview",
        "name": "Gemini 3 Flash Preview",
        "badge": "Deep Detail",
        "description": "Richer architectural detail and nuanced constraint reasoning (~6-7s)."
    },
    {
        "id": "gemini-flash-lite-latest",
        "name": "Gemini Flash-Lite Latest",
        "badge": "Evergreen Alias",
        "description": "Automatically tracks Google's latest stable Flash-Lite release."
    }
]

def build_prompt_payload(
    idea: str,
    purpose: Optional[str] = None,
    context: Optional[str] = None,
    output_format: Optional[str] = None,
    constraints: Optional[str] = None,
    is_regenerate: bool = False,
    instruction: Optional[str] = None,
    current_prompt: Optional[str] = None
) -> str:
    parts = [f"Rough User Idea:\n{idea.strip()}"]
    
    if purpose and purpose.strip():
        parts.append(f"Prompt Purpose / Objective:\n{purpose.strip()}")
    if context and context.strip():
        parts.append(f"Additional Context & Requirements:\n{context.strip()}")
    if output_format and output_format.strip():
        parts.append(f"Desired Output Format:\n{output_format.strip()}")
    if constraints and constraints.strip():
        parts.append(f"Constraints / Things to Avoid:\n{constraints.strip()}")
    if is_regenerate and current_prompt and current_prompt.strip():
        parts.append(f"Current Prompt Draft:\n{current_prompt.strip()}")
    if is_regenerate and instruction and instruction.strip():
        parts.append(f"Refinement Instruction:\n{instruction.strip()}")

    return "\n\n".join(parts)

# Upper bound (seconds) for the whole Gemini failover cascade. Keeps total
# latency predictable and below the serverless function limit (see vercel.json).
GEMINI_TIME_BUDGET_SECONDS = float(os.getenv("GEMINI_TIME_BUDGET_SECONDS", "24"))


async def call_gemini_api(payload: dict, candidate_models: List[str]) -> str:
    # Build unique deduplicated list of candidate models preserving order
    unique_models: List[str] = []
    for model in candidate_models:
        m = (model or "").strip()
        if m and m not in unique_models:
            unique_models.append(m)

    last_error = ""
    deadline = time.monotonic() + GEMINI_TIME_BUDGET_SECONDS
    # Pass 1 tries full candidate cascade; Pass 2 retries top 3 fastest models on transient spikes
    passes = [
        (unique_models, 7.0),
        (unique_models[:3], 8.0),
    ]
    for pass_num, (models_for_pass, req_timeout) in enumerate(passes):
        for model in models_for_pass:
            remaining = deadline - time.monotonic()
            if remaining < 1.0:
                logger.warning("Gemini time budget exhausted; stopping failover. Last error: %s", last_error[:100])
                raise HTTPException(
                    status_code=503,
                    detail="AI service is momentarily experiencing high demand across providers. Please retry in a moment."
                )
            effective_timeout = min(req_timeout, remaining)

            # Key goes in a header, not the URL, so it never ends up in request logs.
            url = f"{settings.ai_base_url}/models/{model}:generateContent"
            try:
                async with httpx.AsyncClient(timeout=effective_timeout) as client:
                    response = await client.post(
                        url,
                        json=payload,
                        headers={
                            "Content-Type": "application/json",
                            "x-goog-api-key": settings.ai_api_key,
                        }
                    )

                if response.status_code == 200:
                    data = response.json()
                    candidates = data.get("candidates", [])
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts", []) or [{}]
                        text = (parts[0].get("text") or "").strip()
                        if text:
                            return text
                    # 200 but no usable text (e.g. safety block or empty candidate): try next model
                    last_error = f"Model {model} returned an empty response."
                    logger.warning(f"[Pass {pass_num+1}] {last_error} Failing over...")
                    continue

                # If 503 (demand spike), 429 (rate limit), or other non-200 status
                error_data = response.json() if "application/json" in response.headers.get("content-type", "") else {}
                last_error = error_data.get("error", {}).get("message", response.text)
                logger.warning(
                    f"[Pass {pass_num+1}] Model {model} returned status {response.status_code}: {last_error[:100]}. Failing over..."
                )

                # Fail fast on invalid credentials instead of looping through fallback models
                if response.status_code in (400, 401, 403) and "api key" in last_error.lower():
                    raise HTTPException(status_code=400, detail=f"Invalid Gemini API key: {last_error}")

                if response.status_code in (429, 503):
                    await asyncio.sleep(0.25)

            except HTTPException:
                raise
            except httpx.TimeoutException:
                last_error = f"Model {model} timed out after {req_timeout:.0f}s."
                logger.warning(f"[Pass {pass_num+1}] {last_error} Failing over to next candidate...")
            except Exception as e:
                last_error = str(e)
                logger.warning(f"[Pass {pass_num+1}] Error calling model {model}: {last_error}. Failing over...")

        if pass_num == 0:
            await asyncio.sleep(0.5)

    raise HTTPException(
        status_code=503,
        detail="AI service is momentarily experiencing high demand across providers. Please retry in a moment."
    )

OPENAI_MODELS = {"gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1"}
ALLOWED_CLIENT_MODELS = set(FALLBACK_MODELS) | {m["id"] for m in RECOMMENDED_MODELS} | OPENAI_MODELS


async def call_openai_api(system_prompt: str, user_text: str, temperature: float = 0.7, model_name: Optional[str] = None) -> str:
    """Call OpenAI Chat Completions API requesting strict JSON output."""
    if not settings.has_openai_key:
        raise HTTPException(
            status_code=400,
            detail="OpenAI API Key is missing. Configure OPENAI_API_KEY in backend/.env or environment variables."
        )

    target_model = model_name if model_name in OPENAI_MODELS else (settings.openai_model or "gpt-4o-mini")
    json_contract = (
        '\n\nReturn valid JSON with exact keys: '
        '"generated_prompt" (string), "language_detected" (string), '
        '"clarification_question" (string or null).'
    )
    url = f"{settings.openai_base_url.rstrip('/')}/chat/completions"
    payload = {
        "model": target_model,
        "temperature": temperature,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt + json_contract},
            {"role": "user", "content": user_text},
        ],
    }
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {settings.openai_api_key}",
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(url, json=payload, headers=headers)
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="OpenAI request timed out. Please retry in a moment.")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"OpenAI connection error: {str(e)}")

    if response.status_code == 200:
        data = response.json()
        choices = data.get("choices", [])
        if choices:
            return choices[0].get("message", {}).get("content", "")

    error_data = response.json() if "application/json" in response.headers.get("content-type", "") else {}
    err_msg = error_data.get("error", {}).get("message", response.text)
    if response.status_code in (401, 403):
        raise HTTPException(status_code=400, detail=f"Invalid OpenAI API key: {err_msg}")
    raise HTTPException(status_code=503, detail=f"OpenAI temporarily unavailable: {err_msg[:180]}")


def _resolve_candidate_models(preferred_model: Optional[str] = None) -> List[str]:
    """Order candidate models safely, allowing only known preset models from client headers."""
    primary = settings.ai_model
    if preferred_model and preferred_model.strip() in ALLOWED_CLIENT_MODELS:
        primary = preferred_model.strip()
    return [primary] + [m for m in FALLBACK_MODELS if m != primary]


def _parse_ai_response(raw_text: str) -> Dict[str, Any]:
    """Parse structured JSON output and normalize empty/null clarification strings."""
    try:
        parsed = json.loads(raw_text)
        clarification = parsed.get("clarification_question")
        if isinstance(clarification, str):
            cleaned = clarification.strip()
            clarification = None if cleaned.lower() in ("", "null", "none", "n/a") else cleaned
        else:
            clarification = None

        return {
            "generated_prompt": (parsed.get("generated_prompt") or "").strip(),
            "language_detected": (parsed.get("language_detected") or "English").strip(),
            "clarification_question": clarification
        }
    except json.JSONDecodeError:
        return {
            "generated_prompt": raw_text.strip(),
            "language_detected": "English",
            "clarification_question": None
        }


def _build_gemini_payload(system_prompt: str, user_text: str, temperature: float) -> dict:
    return {
        "system_instruction": {
            "parts": [{"text": system_prompt}]
        },
        "contents": [
            {
                "role": "user",
                "parts": [{"text": user_text}]
            }
        ],
        "generationConfig": {
            "temperature": temperature,
            "response_mime_type": "application/json",
            "response_schema": {
                "type": "OBJECT",
                "properties": {
                    "generated_prompt": {
                        "type": "STRING",
                        "description": "The polished, ready-to-use text prompt"
                    },
                    "language_detected": {
                        "type": "STRING",
                        "description": "Detected input language or mixture"
                    },
                    "clarification_question": {
                        "type": "STRING",
                        "description": "Short clarification question if applicable, else null"
                    }
                },
                "required": ["generated_prompt", "language_detected"]
            }
        }
    }


async def _execute_ai_generation(
    system_prompt: str,
    user_text: str,
    temperature: float,
    preferred_model: Optional[str],
    action_label: str,
) -> Dict[str, Any]:
    if not settings.has_gemini_key and not settings.has_openai_key:
        raise HTTPException(
            status_code=400,
            detail="AI API Key is missing. Please configure a Gemini or OpenAI API key in backend/.env or environment settings."
        )

    cleaned_preferred = preferred_model.strip() if preferred_model else None
    prefer_openai = bool(cleaned_preferred and cleaned_preferred in OPENAI_MODELS and settings.has_openai_key)

    if prefer_openai or not settings.has_gemini_key:
        raw_text = await call_openai_api(system_prompt, user_text, temperature=temperature, model_name=cleaned_preferred)
        return _finalize_result(raw_text)

    models = _resolve_candidate_models(cleaned_preferred)
    payload = _build_gemini_payload(system_prompt, user_text, temperature)

    try:
        raw_text = await call_gemini_api(payload, models)
    except HTTPException as gemini_err:
        if settings.has_openai_key and gemini_err.status_code != 400:
            logger.warning("Gemini unavailable (%s); failing over cleanly to OpenAI.", gemini_err.detail)
            try:
                raw_text = await call_openai_api(system_prompt, user_text, temperature=temperature)
            except HTTPException as openai_err:
                logger.warning("OpenAI backup also unavailable (%s).", openai_err.detail)
                raise gemini_err
        else:
            raise
    except Exception as e:
        if settings.has_openai_key:
            logger.warning("Gemini error (%s); failing over cleanly to OpenAI.", str(e))
            try:
                raw_text = await call_openai_api(system_prompt, user_text, temperature=temperature)
            except Exception as openai_err:
                logger.warning("OpenAI backup failed (%s).", str(openai_err))
                logger.exception("Unexpected error during %s", action_label)
                raise HTTPException(status_code=502, detail=f"{action_label} error: {str(e)}")
        else:
            logger.exception("Unexpected error during %s", action_label)
            raise HTTPException(status_code=502, detail=f"{action_label} error: {str(e)}")

    return _finalize_result(raw_text)


def _finalize_result(raw_text: str) -> Dict[str, Any]:
    """Parse the provider output and refuse to return an empty prompt."""
    result = _parse_ai_response(raw_text)
    if not result["generated_prompt"]:
        # Never persist or show an empty prompt.
        raise HTTPException(
            status_code=502,
            detail="The AI returned an empty prompt. Please try again."
        )
    return result


async def generate_prompt(
    idea: str,
    purpose: Optional[str] = None,
    context: Optional[str] = None,
    output_format: Optional[str] = None,
    constraints: Optional[str] = None,
    preferred_model: Optional[str] = None
) -> Dict[str, Any]:
    user_prompt_text = build_prompt_payload(idea, purpose, context, output_format, constraints)
    full_user_text = f"Transform this rough user idea and options into a high-grade, structured AI prompt:\n\n{user_prompt_text}"
    return await _execute_ai_generation(
        system_prompt=SYSTEM_INSTRUCTION,
        user_text=full_user_text,
        temperature=0.7,
        preferred_model=preferred_model,
        action_label="Prompt generation",
    )


async def regenerate_prompt(
    idea: str,
    instruction: Optional[str] = None,
    purpose: Optional[str] = None,
    context: Optional[str] = None,
    output_format: Optional[str] = None,
    constraints: Optional[str] = None,
    preferred_model: Optional[str] = None,
    current_prompt: Optional[str] = None
) -> Dict[str, Any]:
    has_refinement = bool(instruction and instruction.strip() and current_prompt and current_prompt.strip())
    user_prompt_text = build_prompt_payload(
        idea,
        purpose,
        context,
        output_format,
        constraints,
        is_regenerate=True,
        instruction=instruction,
        current_prompt=current_prompt,
    )
    action_lead = (
        "Refine the Current Prompt Draft below according to the Refinement Instruction:"
        if has_refinement
        else "Transform this rough user idea into a fresh, distinct alternative AI prompt:"
    )
    return await _execute_ai_generation(
        system_prompt=SYSTEM_INSTRUCTION + "\n\n" + REGENERATE_MODIFIER,
        user_text=f"{action_lead}\n\n{user_prompt_text}",
        temperature=0.45 if has_refinement else 0.85,
        preferred_model=preferred_model,
        action_label="Prompt regeneration",
    )
