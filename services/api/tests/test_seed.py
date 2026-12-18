import random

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
