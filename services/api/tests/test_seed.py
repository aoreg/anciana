import random
from datetime import date

from anciana.db import TrainingSession, User
from anciana.progress import progress_for
from anciana.seed import seed_demo


def test_seed_builds_improving_history(db):
    assert seed_demo(db, random.Random(7))
    assert not seed_demo(db)  # idempotent
    eleanor = db.query(User).filter_by(email="eleanor@demo.anciana.app").one()
    sessions = db.query(TrainingSession).filter_by(user_id=eleanor.id).count()
    assert sessions >= 20
    prog = progress_for(db, eleanor)
    assert prog["summary"]["sessions_completed"] == sessions
    mean_level = sum(d["level"] for d in prog["domains"]) / 5
    assert mean_level >= 3  # simulated skill growth should lift levels above the start


def test_attention_flags_rules():
    from anciana.progress import attention_flags

    today = date(2026, 12, 20)
    dom = {"label": "Memory", "recent_accuracy": 0.3, "attempts": 8, "series": []}
    prog = {"summary": {"last_session": "2026-12-10"}, "domains": [dom]}
    kinds = [f["kind"] for f in attention_flags(prog, today)]
    assert kinds == ["inactive", "struggling"]

    dom["series"] = [{"date": "2026-12-12", "level": 6}, {"date": "2026-12-19", "level": 3}]
    prog["summary"]["last_session"] = "2026-12-19"
    flags = attention_flags(prog, today)
    assert flags == [{"kind": "declining", "text": "Memory level down 3 in 2 weeks"}]


def test_seeded_buckets_cover_recent_training(db):
    seed_demo(db, random.Random(3))
    eleanor = db.query(User).filter_by(email="eleanor@demo.anciana.app").one()
    prog = progress_for(db, eleanor)
    assert sum(w["sessions"] for w in prog["weekly"]) >= 10
    recent = prog["weekly"][-2]
    assert recent["accuracy"] is not None and 0 <= recent["consistency"] <= 1
    assert sum(d["attempts"] for d in recent["domains"].values()) > 0
    assert sum(m["sessions"] for m in prog["monthly"]) == prog["summary"]["sessions_completed"]


def test_quick_accounts_log_in_with_pin_123_and_are_linked(db):
    from anciana.auth import can_view, verify_pin
    from anciana.seed import QUICK_CARETAKER, QUICK_PIN, QUICK_USER, seed_quick_accounts

    seed_demo(db, random.Random(1))
    assert seed_quick_accounts(db, random.Random(2))
    assert not seed_quick_accounts(db)  # idempotent
    user = db.query(User).filter_by(email=QUICK_USER).one()
    caretaker = db.query(User).filter_by(email=QUICK_CARETAKER).one()
    assert verify_pin(QUICK_PIN, user.pin_hash) and verify_pin(QUICK_PIN, caretaker.pin_hash)
    assert can_view(db, caretaker, user.id)
    assert progress_for(db, user)["summary"]["day_streak"] >= 25
