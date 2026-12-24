"""Demo data: fictional people with several weeks of simulated sessions.

History is produced by running the real engine with a simulated user whose skill grows over
time, so charts in the app and portal show realistic adaptive-difficulty behaviour.
All demo accounts use PIN 1234.
"""

from __future__ import annotations

import math
import random
from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from .auth import hash_pin
from .db import Attempt, CareLink, CareNote, SafetyEvent, TrainingSession, User
from .engine import Domain, ExerciseItem
from .engine.simulate import sample_answer
from .llm import TemplateProvider
from .sessions import SessionRunner
from .speech import NoServerSpeech

DEMO_PIN = "1234"

DEMO_PEOPLE = [
    # email, name, role, birth_year
    ("eleanor@demo.anciana.app", "Eleanor Reid", "senior", 1946),
    ("george@demo.anciana.app", "George Tran", "senior", 1941),
    ("maria@demo.anciana.app", "Maria Reid", "caregiver", 1972),
    ("dr.shah@demo.anciana.app", "Dr. Priya Shah", "provider", 1980),
]


def _simulate_history(
    db: Session,
    user: User,
    days: int,
    sessions_per_week: float,
    start_skill: dict[Domain, float],
    growth: float,
    rng: random.Random,
    idle_days: int = 0,
) -> None:
    runner = SessionRunner(db, TemplateProvider(), NoServerSpeech(), items_per_session=10, demo_hints=False, rng=rng)
    today = datetime.now(UTC).replace(hour=15, minute=0, second=0, microsecond=0)
    for day_offset in range(days, idle_days, -1):
        if rng.random() > sessions_per_week / 7:
            continue
        day = today - timedelta(days=day_offset, hours=rng.randint(-5, 3))
        progress = 1 - day_offset / days
        session, turn = runner.start(user)
        clock = day
        while True:
            attempt = db.get(Attempt, turn.turn_id)
            assert attempt is not None
            item = ExerciseItem.from_dict(attempt.item)
            skill = start_skill[item.domain] + growth * progress
            p = 1 / (1 + math.exp(-(skill - item.level) * 1.3))
            correct = attempt.phase == "setup" or rng.random() < p
            expected = item.expected_latency_s
            latency = max(1.0, rng.gauss(expected * (1.5 - 0.6 * progress), expected * 0.3))
            attempt.created_at = clock
            clock += timedelta(seconds=latency + rng.randint(20, 60))
            out = runner.answer(session, user, sample_answer(item, correct, rng), round(latency, 2))
            attempt.answered_at = clock
            if out.done or out.next is None:
                break
            turn = out.next
        session.started_at = day
        session.ended_at = clock
    db.commit()


def seed_demo(db: Session, rng: random.Random | None = None) -> bool:
    """Create demo people and history once. Returns False if they already exist."""
    if db.query(User).filter_by(email=DEMO_PEOPLE[0][0]).first():
        return False
    rng = rng or random.Random(42)
    users = {}
    for email, name, role, birth_year in DEMO_PEOPLE:
        u = User(
            email=email,
            name=name,
            role=role,
            birth_year=birth_year,
            pin_hash=hash_pin(DEMO_PIN),
            consented_at=datetime.now(UTC),
            settings={"text_scale": 1.3, "speech_rate": 0.9},
        )
        db.add(u)
        users[email.split("@")[0]] = u
    db.flush()
    eleanor, george = users["eleanor"], users["george"]
    links = [
        (eleanor, users["maria"], "Daughter"),
        (eleanor, users["dr.shah"], "Occupational therapist"),
        (george, users["dr.shah"], "Occupational therapist"),
    ]
    for patient, member, label in links:
        db.add(CareLink(patient_id=patient.id, member_id=member.id, relationship_label=label))
    db.commit()

    _simulate_history(
        db,
        eleanor,
        days=42,
        sessions_per_week=5,
        start_skill={
            Domain.MEMORY: 2.0,
            Domain.ATTENTION: 3.0,
            Domain.EXECUTIVE: 2.5,
            Domain.LANGUAGE: 3.0,
            Domain.VISUAL: 3.5,
        },
        growth=3.5,
        rng=rng,
    )
    _simulate_history(
        db,
        george,
        days=26,
        sessions_per_week=3,
        start_skill={
            Domain.MEMORY: 1.5,
            Domain.ATTENTION: 2.0,
            Domain.EXECUTIVE: 2.0,
            Domain.LANGUAGE: 2.5,
            Domain.VISUAL: 2.0,
        },
        growth=1.5,
        rng=rng,
        idle_days=5,  # George has gone quiet, so the portal flags him for a check-in
    )
    last = db.query(TrainingSession).filter_by(user_id=george.id).order_by(TrainingSession.started_at.desc()).first()
    db.add(
        SafetyEvent(
            user_id=george.id,
            session_id=last.id if last else None,
            category="distress",
            transcript="I'm so scared I'll fall again, I feel dizzy today",
            created_at=datetime.now(UTC) - timedelta(hours=20),
        )
    )
    db.add(
        CareNote(
            patient_id=eleanor.id,
            author_id=users["dr.shah"].id,
            text="Discharged after hip fracture repair. Goal: 5 sessions a week, focus on short-term memory "
            "for medication routines. Review progress at 6-week visit.",
            created_at=datetime.now(UTC) - timedelta(days=40),
        )
    )
    db.commit()
    return True
