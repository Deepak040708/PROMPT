import os
import tempfile
import pytest
from unittest.mock import patch
from httpx import AsyncClient, ASGITransport

from backend.app.config import settings
from backend.app.database import init_db, insert_prompt
from backend.app.main import app

@pytest.fixture(autouse=True)
def setup_test_db(tmp_path):
    # Use isolated temporary database for tests
    test_db = tmp_path / "test_prompts.db"
    settings.database_path = str(test_db)
    init_db()
    yield
    if test_db.exists():
        test_db.unlink(missing_ok=True)

@pytest.mark.asyncio
async def test_health_check():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        response = await ac.get("/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "healthy"
        assert data["app"] == "PromptCraft"

@pytest.mark.asyncio
async def test_empty_input_validation():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        response = await ac.post("/api/prompts/generate", json={"idea": "   "})
        assert response.status_code == 400
        assert "empty" in response.json()["detail"].lower()

@pytest.mark.asyncio
async def test_database_crud_and_persistence():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        prompt_id = "test-uuid-1234"
        row = insert_prompt(
            prompt_id=prompt_id,
            original_idea="Initial draft idea with 'quotes' & \"special\" characters 🚀",
            generated_prompt="A well structured prompt for test purposes",
            purpose="Build SaaS",
            context="Mobile first",
            output_format="Markdown table",
            constraints="No heavy dependencies",
            language_detected="English",
            clarification_question=None,
            is_saved=False
        )
        assert row["id"] == prompt_id
        assert row["purpose"] == "Build SaaS"

        # 2. Get by ID
        res = await ac.get(f"/api/prompts/{prompt_id}")
        assert res.status_code == 200
        body = res.json()
        assert body["id"] == prompt_id
        assert body["is_saved"] is False
        assert body["context"] == "Mobile first"

        # 3. Edit / PUT
        updated_text = "Updated prompt text by the user with emoji 🎉 and \n\n newlines"
        res_put = await ac.put(f"/api/prompts/{prompt_id}", json={"generated_prompt": updated_text})
        assert res_put.status_code == 200
        assert res_put.json()["generated_prompt"] == updated_text

        # 4. Save toggle / PATCH
        res_save = await ac.patch(f"/api/prompts/{prompt_id}/save", json={"is_saved": True})
        assert res_save.status_code == 200
        assert res_save.json()["is_saved"] is True

        # 5. Check saved endpoint
        res_saved = await ac.get("/api/prompts/saved")
        assert res_saved.status_code == 200
        saved_items = res_saved.json()["prompts"]
        assert len(saved_items) == 1
        assert saved_items[0]["id"] == prompt_id

        # 6. Search history by keyword or purpose
        res_search = await ac.get("/api/prompts/history?search=SaaS")
        assert res_search.status_code == 200
        assert len(res_search.json()["prompts"]) == 1

        # Search no match
        res_nomatch = await ac.get("/api/prompts/history?search=NonExistentKeywordXYZ")
        assert res_nomatch.status_code == 200
        assert len(res_nomatch.json()["prompts"]) == 0

        # 7. Delete
        res_del = await ac.delete(f"/api/prompts/{prompt_id}")
        assert res_del.status_code == 200

        # Verify 404 after deletion
        res_after = await ac.get(f"/api/prompts/{prompt_id}")
        assert res_after.status_code == 404

@pytest.mark.asyncio
async def test_special_characters_and_long_prompts():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        special_idea = "Idea with தமிழ், Thanglish, Chinese (中文), emojis 🌟🔥, quotes \"'` and SQL-like ' OR 1=1 --"
        prompt_id = "test-special-chars"
        row = insert_prompt(
            prompt_id=prompt_id,
            original_idea=special_idea,
            generated_prompt="A" * 5000, # Long prompt
            purpose="Special Char Verification",
            is_saved=True
        )
        assert row["id"] == prompt_id
        res = await ac.get(f"/api/prompts/{prompt_id}")
        assert res.status_code == 200
        assert res.json()["original_idea"] == special_idea
        assert len(res.json()["generated_prompt"]) == 5000

@pytest.mark.asyncio
async def test_missing_credentials_handling():
    original_key = settings.ai_api_key
    original_openai = settings.openai_api_key
    settings.ai_api_key = ""
    settings.openai_api_key = ""
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            res = await ac.post("/api/prompts/generate", json={"idea": "Testing missing key error"})
            assert res.status_code == 400
            assert "AI API Key is missing" in res.json()["detail"]
    finally:
        settings.ai_api_key = original_key
        settings.openai_api_key = original_openai

@pytest.mark.asyncio
async def test_mocked_provider_failure():
    # Test graceful error propagation when no backup provider is active
    original_openai = settings.openai_api_key
    settings.openai_api_key = ""
    try:
        with patch("backend.app.services.ai_service.call_gemini_api", side_effect=Exception("Simulated provider network failure")):
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
                res = await ac.post("/api/prompts/generate", json={"idea": "Testing provider error"})
                assert res.status_code == 502
                assert "Simulated provider network failure" in res.json()["detail"]
    finally:
        settings.openai_api_key = original_openai

@pytest.mark.asyncio
async def test_settings_endpoints():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/api/settings")
        assert res.status_code == 200
        data = res.json()
        assert "configured" in data
        assert "model" in data
        assert "masked_api_key" in data
        assert len(data.get("recommended_models", [])) >= 3
        assert len(data.get("fallback_models", [])) >= 3
        # Ensure API key characters are never leaked
        assert data["masked_api_key"] in ("", "••••••••••••••••")

@pytest.mark.asyncio
async def test_regenerate_with_refine_instruction():
    insert_prompt(
        prompt_id="prompt-refine-1",
        original_idea="Build a personal task manager",
        generated_prompt="Initial verbose prompt text",
        is_saved=True,
        device_id="refine-device"
    )
    mock_result = {
        "generated_prompt": "Concise refined prompt text",
        "language_detected": "English",
        "clarification_question": None
    }
    with patch("backend.app.routes.prompts.ai_regenerate", return_value=mock_result) as mock_regen:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            res = await ac.post(
                "/api/prompts/regenerate",
                json={"id": "prompt-refine-1", "instruction": "Make it concise"},
                headers={"X-Device-ID": "refine-device"}
            )
            assert res.status_code == 200
            body = res.json()
            assert body["generated_prompt"] == "Concise refined prompt text"
            assert body["is_saved"] is True
            mock_regen.assert_awaited_once()

@pytest.mark.asyncio
async def test_ai_generation_with_optional_controls_live():
    if not settings.is_configured:
        pytest.skip("AI API key not configured")

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        payload = {
            "idea": "enaku oru study app venum students ku useful ah irukanum",
            "purpose": "Academic exam preparation and flashcards",
            "context": "Must work offline on Android phones",
            "output_format": "Markdown specifications with feature list",
            "constraints": "Do not include paid microtransactions"
        }
        res = await ac.post("/api/prompts/generate", json=payload)
        assert res.status_code == 201
        data = res.json()
        assert "generated_prompt" in data
        assert len(data["generated_prompt"]) > 50
        assert data["purpose"] == payload["purpose"]
        assert data["context"] == payload["context"]
        assert data["output_format"] == payload["output_format"]
        assert data["constraints"] == payload["constraints"]

@pytest.mark.asyncio
async def test_device_isolation():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        device_a = "device-alpha-111"
        device_b = "device-beta-222"

        # Insert prompts directly for each device
        row_a = insert_prompt(
            prompt_id="prompt-dev-a",
            original_idea="Device A private recipe",
            generated_prompt="Prompt specifically for Device A",
            is_saved=True,
            device_id=device_a
        )
        row_b = insert_prompt(
            prompt_id="prompt-dev-b",
            original_idea="Device B financial model",
            generated_prompt="Prompt specifically for Device B",
            is_saved=True,
            device_id=device_b
        )

        # Device A requests history
        res_a = await ac.get("/api/prompts/history", headers={"X-Device-ID": device_a})
        assert res_a.status_code == 200
        ids_a = [p["id"] for p in res_a.json()["prompts"]]
        assert "prompt-dev-a" in ids_a
        assert "prompt-dev-b" not in ids_a

        # Device B requests history
        res_b = await ac.get("/api/prompts/history", headers={"X-Device-ID": device_b})
        assert res_b.status_code == 200
        ids_b = [p["id"] for p in res_b.json()["prompts"]]
        assert "prompt-dev-b" in ids_b
        assert "prompt-dev-a" not in ids_b

        # Device A requests saved prompts
        res_saved_a = await ac.get("/api/prompts/saved", headers={"X-Device-ID": device_a})
        assert res_saved_a.status_code == 200
        saved_ids_a = [p["id"] for p in res_saved_a.json()["prompts"]]
        assert "prompt-dev-a" in saved_ids_a
        assert "prompt-dev-b" not in saved_ids_a

        # Device A tries to delete Device B's prompt -> should fail with 404
        del_attempt = await ac.delete("/api/prompts/prompt-dev-b", headers={"X-Device-ID": device_a})
        assert del_attempt.status_code == 404

        # Device B can delete Device B's prompt
        del_success = await ac.delete("/api/prompts/prompt-dev-b", headers={"X-Device-ID": device_b})
        assert del_success.status_code == 200

def test_model_allowlist_and_null_clarification_cleanup():
    from backend.app.services.ai_service import _resolve_candidate_models, _parse_ai_response

    # Allowed preset promoted to primary
    ordered = _resolve_candidate_models("gemini-3-flash-preview")
    assert ordered[0] == "gemini-3-flash-preview"
    assert len(ordered) == len(set(ordered))

    # Unknown/malicious model string safely ignored
    fallback_ordered = _resolve_candidate_models("../../evil-endpoint")
    assert "../../evil-endpoint" not in fallback_ordered
    assert fallback_ordered[0] == settings.ai_model

    # String "null" / "None" / "" normalized to None
    parsed_null = _parse_ai_response('{"generated_prompt": "Test", "language_detected": "English", "clarification_question": "null"}')
    assert parsed_null["clarification_question"] is None
    parsed_none = _parse_ai_response('{"generated_prompt": "Test", "language_detected": "English", "clarification_question": " None "}')
    assert parsed_none["clarification_question"] is None
    parsed_valid = _parse_ai_response('{"generated_prompt": "Test", "language_detected": "English", "clarification_question": "Who is the audience?"}')
    assert parsed_valid["clarification_question"] == "Who is the audience?"


@pytest.mark.asyncio
async def test_strict_device_isolation_blocks_null_scope():
    from backend.app.database import insert_prompt, delete_prompt

    insert_prompt("prompt-null-scope", "Null idea", "Null generated", is_saved=False, device_id=None)
    transport = ASGITransport(app=app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as ac:
            r_get = await ac.get("/api/prompts/prompt-null-scope", headers={"X-Device-ID": "device-strict-check"})
            assert r_get.status_code == 404
            r_put = await ac.put(
                "/api/prompts/prompt-null-scope",
                json={"generated_prompt": "hijacked"},
                headers={"X-Device-ID": "device-strict-check"},
            )
            assert r_put.status_code == 404
            r_del = await ac.delete("/api/prompts/prompt-null-scope", headers={"X-Device-ID": "device-strict-check"})
            assert r_del.status_code == 404
    finally:
        delete_prompt("prompt-null-scope")


def test_domain_adaptive_instruction_and_context_refinement():
    from backend.app.services.ai_service import SYSTEM_INSTRUCTION, build_prompt_payload

    assert "software architect" not in SYSTEM_INSTRUCTION.lower()
    assert "Everyday writing & communication" in SYSTEM_INSTRUCTION

    payload_text = build_prompt_payload(
        idea="Write a leave email to my manager",
        is_regenerate=True,
        instruction="Make it warmer",
        current_prompt="Subject: Leave Request\nDear Manager, I need 2 days off.",
    )
    assert "Current Prompt Draft:\nSubject: Leave Request" in payload_text
    assert "Refinement Instruction:\nMake it warmer" in payload_text


@pytest.mark.asyncio
async def test_production_settings_lockdown_and_rate_limiter(monkeypatch):
    from backend.app.services.rate_limit import SlidingWindowRateLimiter
    from fastapi import HTTPException

    # Rate limiter test (isolated instance so shared limiter stays untouched)
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    limiter.check("client-1")
    limiter.check("client-1")
    with pytest.raises(HTTPException) as exc_info:
        limiter.check("client-1")
    assert exc_info.value.status_code == 429

    # Settings lockdown when running under VERCEL=1
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("ADMIN_TOKEN", "top-secret-token")
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res_denied = await ac.post("/api/settings", json={"model": "gemini-3-flash-preview"})
        assert res_denied.status_code == 403

        res_wrong = await ac.post(
            "/api/settings",
            json={"model": "gemini-3-flash-preview"},
            headers={"X-Admin-Token": "wrong"},
        )
        assert res_wrong.status_code == 403


@pytest.mark.asyncio
async def test_openai_support_and_gemini_failover():
    from fastapi import HTTPException
    original_gemini = settings.ai_api_key
    original_openai = settings.openai_api_key
    settings.ai_api_key = "fake-gemini-key"
    settings.openai_api_key = "sk-test-openai-key"
    try:
        mock_openai_json = '{"generated_prompt": "OpenAI fallback prompt", "language_detected": "English", "clarification_question": null}'
        with patch("backend.app.services.ai_service.call_gemini_api", side_effect=HTTPException(status_code=503, detail="Overloaded")), \
             patch("backend.app.services.ai_service.call_openai_api", return_value=mock_openai_json) as mock_openai:
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
                res = await ac.post("/api/prompts/generate", json={"idea": "Write a thank you note"})
                assert res.status_code == 200 or res.status_code == 201
                assert res.json()["generated_prompt"] == "OpenAI fallback prompt"
                assert mock_openai.called

                res_settings = await ac.get("/api/settings")
                assert res_settings.status_code == 200
                data = res_settings.json()
                assert data["has_openai_key"] is True
                assert any(m["id"] == settings.openai_model for m in data["recommended_models"])
    finally:
        settings.ai_api_key = original_gemini
        settings.openai_api_key = original_openai




