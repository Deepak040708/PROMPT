import hmac
import os
import time
from typing import Optional
from fastapi import APIRouter, Header, HTTPException, Request
from ..config import settings
from ..schemas import SettingsResponse, SettingsUpdateRequest
from ..services.ai_service import generate_prompt, RECOMMENDED_MODELS, FALLBACK_MODELS
from ..services.rate_limit import prompt_rate_limiter, resolve_rate_limit_key

router = APIRouter(prefix="/api/settings", tags=["settings"])

def _build_settings_response() -> SettingsResponse:
    models = list(RECOMMENDED_MODELS)
    if settings.has_openai_key:
        models.append({
            "id": settings.openai_model or "gpt-4o-mini",
            "name": f"OpenAI ({settings.openai_model or 'gpt-4o-mini'})",
            "badge": "Backup • OpenAI",
            "description": "Fast, dependable OpenAI model used on demand or automatically if Gemini spikes."
        })
    return SettingsResponse(
        configured=settings.is_configured,
        model=settings.ai_model,
        has_api_key=bool(settings.ai_api_key),
        masked_api_key=settings.masked_api_key,
        has_openai_key=settings.has_openai_key,
        openai_model=settings.openai_model,
        base_url=settings.ai_base_url,
        recommended_models=models,
        fallback_models=FALLBACK_MODELS
    )


@router.get("", response_model=SettingsResponse)
async def get_settings():
    return _build_settings_response()

def _ensure_settings_mutation_allowed(admin_token: Optional[str]) -> None:
    """Block unauthenticated server-wide settings overwrites on Vercel production."""
    if not os.getenv("VERCEL"):
        return
    configured_secret = os.getenv("ADMIN_TOKEN", "").strip()
    if not configured_secret or not admin_token or not hmac.compare_digest(admin_token.strip(), configured_secret):
        raise HTTPException(
            status_code=403,
            detail="Shared server settings cannot be modified publicly in production.",
        )


@router.post("", response_model=SettingsResponse)
async def update_settings(
    req: SettingsUpdateRequest,
    x_admin_token: Optional[str] = Header(default=None, alias="X-Admin-Token"),
):
    _ensure_settings_mutation_allowed(x_admin_token)
    if req.api_key is not None or req.model is not None or req.openai_api_key is not None or req.openai_model is not None:
        settings.update_runtime(
            api_key=req.api_key,
            model=req.model,
            openai_api_key=req.openai_api_key,
            openai_model=req.openai_model,
        )

    return _build_settings_response()

@router.post("/test")
async def test_connection(
    request: Request,
    x_admin_token: Optional[str] = Header(default=None, alias="X-Admin-Token"),
):
    # This endpoint makes a real (billable) AI call, so it is rate limited and,
    # in production, restricted to the admin token like the settings update.
    _ensure_settings_mutation_allowed(x_admin_token)
    prompt_rate_limiter.check(resolve_rate_limit_key(request))

    if not settings.is_configured:
        raise HTTPException(
            status_code=400,
            detail="AI API Key is not configured. Please supply a valid Gemini or OpenAI API key."
        )

    start_time = time.time()
    try:
        result = await generate_prompt("Build a simple portfolio website")
        latency_ms = int((time.time() - start_time) * 1000)
        return {
            "status": "connected",
            "model": settings.ai_model,
            "latency_ms": latency_ms,
            "sample_prompt_preview": result["generated_prompt"][:100] + "..."
        }
    except HTTPException as e:
        raise e
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Connection test failed: {str(e)}")
