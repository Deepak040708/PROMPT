import os
import urllib.request
import json
import sys

BASE_URL = os.getenv("PROMPTCRAFT_BASE_URL", sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000").rstrip("/")
DEVICE_ID = "verify-live-script-device"


def request_json(path, method="GET", data=None):
    url = f"{BASE_URL}{path}"
    headers = {
        "Content-Type": "application/json",
        "X-Device-ID": DEVICE_ID,
    }
    body = json.dumps(data).encode("utf-8") if data is not None else None
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            content = res.read().decode("utf-8")
            return res.status, json.loads(content) if content else {}
    except urllib.error.HTTPError as e:
        content = e.read().decode("utf-8")
        try:
            return e.code, json.loads(content)
        except Exception:
            return e.code, {"raw": content}


def test_live_server():
    print(f"Target server: {BASE_URL}")
    print("--- 1. Testing Live Server Startup & Health ---")
    status, health = request_json("/api/health")
    assert status == 200, f"Health check failed: {status}"
    assert health.get("app") == "PromptCraft", f"Unexpected service: {health}"
    print(f"Health check OK: {health}")

    print("\n--- 2. Testing Settings & Model Metadata ---")
    status, cfg = request_json("/api/settings")
    assert status == 200, f"Settings failed: {status}"
    print(f"Settings OK: model={cfg.get('model')}, configured={cfg.get('configured')}")

    print("\n--- 3. Testing Empty Input Validation ---")
    status, err = request_json("/api/prompts/generate", method="POST", data={"idea": "   "})
    assert status == 400
    print(f"Empty input correctly rejected with 400: {err.get('detail')}")

    print("\n--- 4. Testing Live AI Generation (Thanglish) ---")
    thanglish = "enaku oru study app venum students ku useful ah irukanum"
    payload = {"idea": thanglish, "device_id": DEVICE_ID}
    status, gen = request_json("/api/prompts/generate", method="POST", data=payload)
    assert status == 201, f"Generation failed: {status} {gen}"
    prompt_id = gen["id"]
    print(f"Generated prompt ID: {prompt_id} (Language: {gen.get('language_detected')})")

    print("\n--- 5. Testing Prompt Editing (PUT) with Special Characters ---")
    new_text = gen["generated_prompt"] + "\n\nNote: 'Special quotes' & \"emoji\" support verified."
    status, updated = request_json(f"/api/prompts/{prompt_id}", method="PUT", data={"generated_prompt": new_text})
    assert status == 200
    assert "Special quotes" in updated["generated_prompt"]

    print("\n--- 6. Testing Save / Bookmark Toggle (PATCH) ---")
    status, saved = request_json(f"/api/prompts/{prompt_id}/save", method="PATCH", data={"is_saved": True})
    assert status == 200
    assert saved["is_saved"] is True

    print("\n--- 7. Testing 1-Click Refine / Regeneration (POST) ---")
    status, regen = request_json(
        "/api/prompts/regenerate",
        method="POST",
        data={"id": prompt_id, "instruction": "Make it concise"}
    )
    assert status == 200

    print("\n--- 8. Testing Device-Scoped History & Saved Endpoints ---")
    status, history = request_json("/api/prompts/history")
    assert status == 200 and history["total"] >= 1
    status, saved_list = request_json("/api/prompts/saved")
    assert status == 200 and len(saved_list["prompts"]) >= 1

    print("\n--- 9. Testing Delete ---")
    status, _ = request_json(f"/api/prompts/{prompt_id}", method="DELETE")
    assert status == 200
    status, _ = request_json(f"/api/prompts/{prompt_id}")
    assert status == 404

    print("\n==========================================")
    print("ALL LIVE VERIFICATION CHECKS PASSED CLEANLY!")
    print("==========================================")


if __name__ == "__main__":
    test_live_server()
