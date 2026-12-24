import random

from anciana.engine import ExerciseItem
from anciana.engine.simulate import sample_answer

from .conftest import register


def _current_item(client, headers, session_id):
    """Look up the pending item through the provider-facing transcript view (self access)."""
    me = client.get("/me", headers=headers).json()
    sessions = client.get(f"/patients/{me['id']}/sessions", headers=headers).json()["sessions"]
    session = next(s for s in sessions if s["id"] == session_id)
    return session["turns"][-1]


def test_full_session_flow(client):
    headers = register(client)
    r = client.post("/sessions", headers=headers)
    assert r.status_code == 201, r.text
    data = r.json()
    sid = data["session_id"]
    turn = data["turn"]
    assert turn["text"].startswith("Hello Ada")
    assert turn["hints"]

    rng = random.Random(0)
    from anciana import db as dbmod

    results = []
    for _ in range(30):
        with dbmod.session_factory()() as s:
            attempt = s.get(dbmod.Attempt, turn["turn_id"])
            item = ExerciseItem.from_dict(attempt.item)
            answer = sample_answer(item, True, rng)
        r = client.post(
            f"/sessions/{sid}/answer", headers=headers, json={"transcript": answer, "response_latency_ms": 2000}
        )
        assert r.status_code == 200, r.text
        out = r.json()
        if out["result"]:
            results.append(out["result"])
        if out["done"]:
            break
        turn = out["next"]
    assert out["done"] and out["summary"]["text"]
    assert len(results) == 10
    assert all(r["correct"] for r in results)
    # Ten correct, fast answers across five domains: some levels must have gone up
    assert any(r["level_after"] > r["level_before"] for r in results)

    prog = client.get("/progress", headers=headers).json()
    assert prog["summary"]["sessions_completed"] == 1
    assert sum(d["attempts"] for d in prog["domains"]) == 10

    # A finished session takes no more answers
    r = client.post(f"/sessions/{sid}/answer", headers=headers, json={"transcript": "hello"})
    assert r.status_code == 409


def test_safety_pauses_session_and_alerts_provider(client):
    senior = register(client)
    provider = register(client, "doc@example.com", "provider", "Dr Who")
    assert client.post("/patients/link", headers=provider, json={"patient_email": "ada@example.com"}).status_code == 201
    sid = client.post("/sessions", headers=senior).json()["session_id"]
    r = client.post(f"/sessions/{sid}/answer", headers=senior, json={"transcript": "I fell and I can't get up"})
    out = r.json()
    assert out["done"] and out["safety"]["category"] == "emergency"
    pts = client.get("/patients", headers=provider).json()
    assert pts["alerts"][0]["category"] == "emergency"
    aid = pts["alerts"][0]["id"]
    assert client.post(f"/alerts/{aid}/acknowledge", headers=provider).status_code == 200
    assert client.get("/patients", headers=provider).json()["alerts"] == []


def test_access_control(client):
    senior = register(client)
    stranger = register(client, "x@example.com", "caregiver", "Stranger")
    me = client.get("/me", headers=senior).json()
    assert client.get(f"/patients/{me['id']}/progress", headers=stranger).status_code == 403
    assert client.post("/sessions", headers=stranger).status_code == 403
    assert client.get("/progress").status_code == 401


def test_login_and_wrong_pin(client):
    register(client)
    assert client.post("/auth/login", json={"email": "ada@example.com", "pin": "1234"}).status_code == 200
    assert client.post("/auth/login", json={"email": "ada@example.com", "pin": "9999"}).status_code == 401


def test_consent_required(client):
    r = client.post("/auth/register", json={"email": "n@example.com", "pin": "1234", "name": "N", "consent": False})
    assert r.status_code == 400


def test_delete_account(client):
    headers = register(client)
    client.post("/sessions", headers=headers)
    assert client.delete("/me", headers=headers).status_code == 204
    assert client.get("/me", headers=headers).status_code == 401


def test_audio_answer_without_server_speech_returns_501(client):
    headers = register(client)
    sid = client.post("/sessions", headers=headers).json()["session_id"]
    r = client.post(f"/sessions/{sid}/answer/audio", headers=headers, files={"audio": ("a.m4a", b"0000", "audio/mp4")})
    assert r.status_code == 501


def test_health(client):
    assert client.get("/health").json()["llm"] == "mock"


def test_listening_items_do_not_show_answers_on_screen():
    import random as _r

    from anciana.engine import Domain, generate
    from anciana.sessions import display_text

    item = generate(Domain.MEMORY, 1, _r.Random(1))
    shown = display_text(item, "ask", item.script)
    assert not any(w in shown for w in item.answer["words"])
    att = generate(Domain.ATTENTION, 5, _r.Random(1))
    assert not any(w in display_text(att, "ask", att.script) for w in att.answer["targets"])


def test_care_notes_are_for_the_care_team_only(client):
    senior = register(client)
    provider = register(client, "doc@example.com", "provider", "Dr Who")
    stranger = register(client, "x@example.com", "caregiver", "Stranger")
    client.post("/patients/link", headers=provider, json={"patient_email": "ada@example.com"})
    pid = client.get("/me", headers=senior).json()["id"]

    r = client.post(f"/patients/{pid}/notes", headers=provider, json={"text": "  Started week 1.  "})
    assert r.status_code == 201 and r.json()["text"] == "Started week 1." and r.json()["author"] == "Dr Who"
    assert [n["text"] for n in client.get(f"/patients/{pid}/notes", headers=provider).json()["notes"]] == [
        "Started week 1."
    ]
    assert client.get(f"/patients/{pid}/notes", headers=senior).status_code == 403
    assert client.get(f"/patients/{pid}/notes", headers=stranger).status_code == 403
    assert client.post(f"/patients/{pid}/notes", headers=provider, json={"text": ""}).status_code == 422

    assert client.delete("/me", headers=senior).status_code == 204


def test_patient_list_flags_new_participant_as_inactive(client):
    register(client)
    provider = register(client, "doc@example.com", "provider", "Dr Who")
    client.post("/patients/link", headers=provider, json={"patient_email": "ada@example.com"})
    row = client.get("/patients", headers=provider).json()["patients"][0]
    assert row["flags"] == [{"kind": "inactive", "text": "No sessions yet"}]


def test_register_with_profile_and_update_settings(client):
    r = client.post(
        "/auth/register",
        json={
            "email": "p@example.com",
            "pin": "1234",
            "name": "Pat",
            "birth_year": 1956,
            "consent": True,
            "settings": {"gender": "female", "weight": 60, "weight_unit": "kg", "height": 164, "height_unit": "cm"},
        },
    )
    assert r.status_code == 201
    user = r.json()["user"]
    assert user["settings"]["height"] == 164 and user["birth_year"] == 1956 and user["joined"]
    h = {"Authorization": f"Bearer {r.json()['token']}"}
    out = client.patch(
        "/me/settings", headers=h, json={"contact_phone": "+1 416 555 0100", "target_date": "2027-03-31"}
    )
    assert out.json()["settings"]["contact_phone"] == "+1 416 555 0100"
    assert out.json()["settings"]["gender"] == "female"
    assert client.patch("/me/settings", headers=h, json={"gender": "robot"}).status_code == 422
    assert client.patch("/me", headers=h, json={"name": "Patricia"}).json()["name"] == "Patricia"


def test_progress_has_weekly_and_monthly_buckets(client):
    headers = register(client)
    prog = client.get("/progress", headers=headers).json()
    assert len(prog["weekly"]) == 5 and len(prog["monthly"]) == 12
    assert prog["weekly"][-1]["sessions"] == 0 and prog["weekly"][-1]["accuracy"] is None


def test_repeated_wrong_pins_lock_the_account(client):
    from anciana import auth

    auth._failed_logins.clear()
    register(client)
    bad = {"email": "ada@example.com", "pin": "0000"}
    codes = [client.post("/auth/login", json=bad).status_code for _ in range(6)]
    assert codes == [401] * 5 + [429]
    assert client.post("/auth/login", json={"email": "ada@example.com", "pin": "1234"}).status_code == 429
    auth._failed_logins.clear()


def test_three_digit_pin_logs_in_but_cannot_register(client):
    r = client.post("/auth/register", json={"email": "t@example.com", "pin": "123", "name": "T", "consent": True})
    assert r.status_code == 422
    assert client.post("/auth/login", json={"email": "t@example.com", "pin": "123"}).status_code == 401
