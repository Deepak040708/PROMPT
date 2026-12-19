import os
import tempfile
import pytest
from unittest.mock import patch
from httpx import AsyncClient, ASGITransport

from backend.app.config import settings
from backend.app.database import init_db, insert_prompt, get_connection
from backend.app.main import app

TEST_DEVICE = "test-device-0001"
DEVICE_HEADERS = {"X-Device-ID": TEST_DEVICE}

@pytest.fixture(autouse=True)
def setup_test_db(tmp_path):
    from backend.app.services.rate_limit import prompt_rate_limiter

    # Use isolated temporary database for tests
    test_db = tmp_path / "test_prompts.db"
    settings.database_path = str(test_db)
    init_db()
    if settings.uses_postgres:
        # Shared Postgres database: start every test from an empty table.
        conn = get_connection()
        with conn:
            conn.execute("TRUNCATE TABLE prompts")
    prompt_rate_limiter.clear()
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
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", headers=DEVICE_HEADERS) as ac:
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
            is_saved=False,
            device_id=TEST_DEVICE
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
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", headers=DEVICE_HEADERS) as ac:
        special_idea = "Idea with தமிழ், Thanglish, Chinese (中文), emojis 🌟🔥, quotes \"'` and SQL-like ' OR 1=1 --"
        prompt_id = "test-special-chars"
        row = insert_prompt(
            prompt_id=prompt_id,
            original_idea=special_idea,
            generated_prompt="A" * 5000, # Long prompt
            purpose="Special Char Verification",
            is_saved=True,
            device_id=TEST_DEVICE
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
            res = await ac.post("/api/prompts/generate", json={"idea": "Testing missing key error"}, headers=DEVICE_HEADERS)
            assert res.status_code == 400
            assert "AI API Key is missing" in res.json()["detail"]
    finally:
        settings.ai_api_key = original_key
        settings.openai_api_key = original_openai

@pytest.mark.asyncio
async def test_mocked_provider_failure():
    # Test graceful error propagation when no backup provider is active
    original_openai = settings.openai_api_key
    original_key = settings.ai_api_key
    settings.openai_api_key = ""
    settings.ai_api_key = "fake-gemini-key"  # deterministic: do not depend on a real key in the environment
    try:
        with patch("backend.app.services.ai_service.call_gemini_api", side_effect=Exception("Simulated provider network failure")):
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
                res = await ac.post("/api/prompts/generate", json={"idea": "Testing provider error"}, headers=DEVICE_HEADERS)
                assert res.status_code == 502
                assert "Simulated provider network failure" in res.json()["detail"]
    finally:
        settings.openai_api_key = original_openai
        settings.ai_api_key = original_key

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
        res = await ac.post("/api/prompts/generate", json=payload, headers=DEVICE_HEADERS)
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
    from backend.app.database import get_connection

    # Legacy rows created before device scoping have device_id NULL.
    conn = get_connection()
    with conn:
        conn.execute(
            "INSERT INTO prompts (id, original_idea, generated_prompt, is_saved, device_id, created_at, updated_at)"
            " VALUES ('prompt-null-scope', 'Null idea', 'Null generated', 0, NULL, 'now', 'now')"
        )
    conn.close()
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
        conn = get_connection()
        with conn:
            conn.execute("DELETE FROM prompts WHERE id = 'prompt-null-scope'")
        conn.close()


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
                res = await ac.post("/api/prompts/generate", json={"idea": "Write a thank you note"}, headers=DEVICE_HEADERS)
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


@pytest.mark.asyncio
async def test_requests_without_device_id_are_rejected():
    """Regression: unscoped requests used to return every user's data."""
    insert_prompt("prompt-private", "Someone's private idea", "Private prompt", is_saved=True, device_id="owner-device")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        for method, url, kwargs in [
            ("get", "/api/prompts/history", {}),
            ("get", "/api/prompts/saved", {}),
            ("get", "/api/prompts/prompt-private", {}),
            ("put", "/api/prompts/prompt-private", {"json": {"generated_prompt": "hijacked"}}),
            ("patch", "/api/prompts/prompt-private/save", {"json": {"is_saved": False}}),
            ("delete", "/api/prompts/prompt-private", {}),
            ("post", "/api/prompts/generate", {"json": {"idea": "hello"}}),
            ("post", "/api/prompts/regenerate", {"json": {"id": "prompt-private"}}),
        ]:
            res = await getattr(ac, method)(url, **kwargs)
            assert res.status_code == 400, f"{method.upper()} {url} -> {res.status_code}"
            assert "device id" in res.json()["detail"].lower()

        # The owner's data is untouched
        res_owner = await ac.get("/api/prompts/prompt-private", headers={"X-Device-ID": "owner-device"})
        assert res_owner.status_code == 200
        assert res_owner.json()["generated_prompt"] == "Private prompt"
        assert res_owner.json()["is_saved"] is True


@pytest.mark.asyncio
async def test_responses_do_not_expose_device_id():
    insert_prompt("prompt-no-leak", "idea", "prompt", device_id=TEST_DEVICE)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", headers=DEVICE_HEADERS) as ac:
        single = await ac.get("/api/prompts/prompt-no-leak")
        assert "device_id" not in single.json()
        history = await ac.get("/api/prompts/history")
        assert all("device_id" not in p for p in history.json()["prompts"])


def test_database_layer_refuses_unscoped_queries():
    from backend.app.database import list_prompts, count_prompts, get_prompt_by_id, delete_prompt

    for call in (
        lambda: list_prompts(),
        lambda: count_prompts(),
        lambda: get_prompt_by_id("x"),
        lambda: delete_prompt("x"),
        lambda: insert_prompt("x", "idea", "prompt"),
    ):
        with pytest.raises(ValueError):
            call()


@pytest.mark.asyncio
async def test_search_treats_wildcards_literally():
    insert_prompt("p-percent", "Discount of 50% today", "prompt A", device_id=TEST_DEVICE)
    insert_prompt("p-plain", "Nothing special here", "prompt B", device_id=TEST_DEVICE)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", headers=DEVICE_HEADERS) as ac:
        res = await ac.get("/api/prompts/history", params={"search": "%"})
        ids = [p["id"] for p in res.json()["prompts"]]
        assert ids == ["p-percent"]


def test_rate_limit_key_ignores_client_supplied_device_id():
    from backend.app.services.rate_limit import resolve_rate_limit_key

    class FakeRequest:
        headers = {"x-forwarded-for": "203.0.113.7, 10.0.0.1"}
        client = None

    key_a = resolve_rate_limit_key(FakeRequest(), "device-a")
    key_b = resolve_rate_limit_key(FakeRequest(), "device-b")
    assert key_a == key_b == "ip:203.0.113.7"


@pytest.mark.asyncio
async def test_empty_ai_output_is_not_saved():
    original_openai = settings.openai_api_key
    original_key = settings.ai_api_key
    settings.openai_api_key = ""
    settings.ai_api_key = "fake-gemini-key"
    try:
        empty_json = '{"generated_prompt": "   ", "language_detected": "English"}'
        with patch("backend.app.services.ai_service.call_gemini_api", return_value=empty_json):
            async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", headers=DEVICE_HEADERS) as ac:
                res = await ac.post("/api/prompts/generate", json={"idea": "Write something"})
                assert res.status_code == 502
                history = await ac.get("/api/prompts/history")
                assert history.json()["total"] == 0
    finally:
        settings.openai_api_key = original_openai
        settings.ai_api_key = original_key


@pytest.mark.asyncio
async def test_gemini_empty_candidate_fails_over_and_key_is_sent_as_header():
    import httpx
    from backend.app.services import ai_service

    calls = []

    class FakeResponse:
        def __init__(self, status_code, body):
            self.status_code = status_code
            self._body = body
            self.headers = {"content-type": "application/json"}
            self.text = str(body)

        def json(self):
            return self._body

    responses = [
        FakeResponse(200, {"candidates": [{"content": {"parts": [{"text": ""}]}}]}),
        FakeResponse(200, {"candidates": [{"content": {"parts": [{"text": "Real prompt"}]}}]}),
    ]

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *exc):
            return False

        async def post(self, url, json=None, headers=None):
            calls.append((url, headers))
            return responses[len(calls) - 1]

    original_key = settings.ai_api_key
    settings.ai_api_key = "secret-test-key"
    try:
        with patch.object(httpx, "AsyncClient", FakeClient):
            text = await ai_service.call_gemini_api({}, ["model-a", "model-b"])
    finally:
        settings.ai_api_key = original_key

    assert text == "Real prompt"
    assert len(calls) == 2  # empty candidate triggered failover to the next model
    for url, headers in calls:
        assert "secret-test-key" not in url and "key=" not in url
        assert headers["x-goog-api-key"] == "secret-test-key"


@pytest.mark.asyncio
async def test_gemini_time_budget_stops_failover(monkeypatch):
    from fastapi import HTTPException
    from backend.app.services import ai_service

    monkeypatch.setattr(ai_service, "GEMINI_TIME_BUDGET_SECONDS", 0.0)
    with pytest.raises(HTTPException) as exc_info:
        await ai_service.call_gemini_api({}, ["model-a", "model-b"])
    assert exc_info.value.status_code == 503


@pytest.mark.asyncio
async def test_connection_test_endpoint_locked_down_in_production(monkeypatch):
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("ADMIN_TOKEN", "top-secret-token")
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        assert (await ac.post("/api/settings/test")).status_code == 403
        assert (await ac.post("/api/settings/test", headers={"X-Admin-Token": "wrong"})).status_code == 403


@pytest.mark.asyncio
async def test_cors_only_allows_known_origins():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        allowed = await ac.get("/api/health", headers={"Origin": "https://promptcraft-dusky.vercel.app"})
        assert allowed.headers.get("access-control-allow-origin") == "https://promptcraft-dusky.vercel.app"
        blocked = await ac.get("/api/health", headers={"Origin": "https://evil.example"})
        assert "access-control-allow-origin" not in blocked.headers
        assert "access-control-allow-credentials" not in allowed.headers


def test_clean_database_url_strips_unsupported_params():
    from backend.app.config import clean_database_url

    assert clean_database_url("") == ""
    assert clean_database_url("  ") == ""
    url = "postgres://user:pw@host.example/db?sslmode=require&supa=base-pooler.x"
    assert clean_database_url(url) == "postgres://user:pw@host.example/db?sslmode=require"
    plain = "postgresql://user:pw@host.example/db"
    assert clean_database_url(plain) == plain


@pytest.mark.asyncio
async def test_health_reports_database_backend():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        data = (await ac.get("/api/health")).json()
        assert data["database"] == ("postgres" if settings.uses_postgres else "sqlite")
        assert isinstance(data["durable_history"], bool)


@pytest.mark.asyncio
async def test_toggle_save_without_explicit_value_flips_state():
    insert_prompt("p-toggle", "idea", "prompt", device_id=TEST_DEVICE)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", headers=DEVICE_HEADERS) as ac:
        first = await ac.patch("/api/prompts/p-toggle/save")
        assert first.json()["is_saved"] is True
        second = await ac.patch("/api/prompts/p-toggle/save")
        assert second.json()["is_saved"] is False
        other = await ac.patch("/api/prompts/p-toggle/save", headers={"X-Device-ID": "someone-else"})
        assert other.status_code == 404


@pytest.mark.asyncio
async def test_search_is_case_insensitive_and_paginates():
    for i in range(5):
        insert_prompt(f"p-page-{i}", f"Study plan number {i}", "Make a plan", device_id=TEST_DEVICE)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", headers=DEVICE_HEADERS) as ac:
        res = await ac.get("/api/prompts/history", params={"search": "STUDY PLAN", "limit": 2, "offset": 0})
        body = res.json()
        assert body["total"] == 5
        assert len(body["prompts"]) == 2
        res2 = await ac.get("/api/prompts/history", params={"search": "study plan", "limit": 2, "offset": 4})
        assert len(res2.json()["prompts"]) == 1
