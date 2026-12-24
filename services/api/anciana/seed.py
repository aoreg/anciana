"""Demo data: fictional people with several weeks of simulated sessions.

History is produced by running the real engine with a simulated user whose skill grows over
time, so charts in the app and portal show realistic adaptive-difficulty behaviour.
The four named demo accounts use PIN 1234. The two quick-login accounts
(user@anciana.app, caretaker@anciana.app) use PIN 123.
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

QUICK_PIN = "123"
QUICK_USER = "user@anciana.app"
QUICK_CARETAKER = "caretaker@anciana.app"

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


def seed_quick_accounts(db: Session, rng: random.Random | None = None) -> bool:
    """One participant and one caretaker for fast demos. Returns False if they already exist."""
    if db.query(User).filter_by(email=QUICK_USER).first():
        return False
    rng = rng or random.Random(7)
    now = datetime.now(UTC)
    user = User(
        email=QUICK_USER,
        name="Elizabeth Moore",
        role="senior",
        birth_year=1951,
        pin_hash=hash_pin(QUICK_PIN),
        consented_at=now,
        settings={"text_scale": 1.15, "speech_rate": 0.9},
    )
    caretaker = User(
        email=QUICK_CARETAKER,
        name="Sam Moore",
        role="caregiver",
        birth_year=1979,
        pin_hash=hash_pin(QUICK_PIN),
        consented_at=now,
        settings={},
    )
    db.add_all([user, caretaker])
    db.flush()
    user.settings = {**user.settings, "contact_name": caretaker.name, "contact_email": QUICK_CARETAKER}
    db.add(CareLink(patient_id=user.id, member_id=caretaker.id, relationship_label="Son"))
    george = db.query(User).filter_by(email="george@demo.anciana.app").first()
    if george:  # gives the caretaker a second person, with an open alert and a check-in flag
        db.add(CareLink(patient_id=george.id, member_id=caretaker.id, relationship_label="Neighbour"))
    db.commit()
    _simulate_history(
        db,
        user,
        days=30,
        sessions_per_week=7,  # every day, so the streak counter shows a real streak
        start_skill={
            Domain.MEMORY: 2.0,
            Domain.ATTENTION: 2.5,
            Domain.EXECUTIVE: 2.0,
            Domain.LANGUAGE: 3.0,
            Domain.VISUAL: 2.5,
        },
        growth=3.0,
        rng=rng,
    )
    return True
