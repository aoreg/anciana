"""Progress analytics for the app's progress screen and the provider portal."""

from __future__ import annotations

from collections import defaultdict
from datetime import UTC, date, datetime, timedelta

from sqlalchemy.orm import Session

from .db import Attempt, DomainLevel, SafetyEvent, TrainingSession, User
from .engine import DOMAIN_LABELS, Domain, consistency


def _day(dt: datetime) -> date:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC).date()


def day_streak(days: set[date], today: date) -> int:
    streak = 0
    cursor = today if today in days else today - timedelta(days=1)
    while cursor in days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def progress_for(db: Session, user: User, today: date | None = None) -> dict:
    today = today or datetime.now(UTC).date()
    sessions = db.query(TrainingSession).filter_by(user_id=user.id).order_by(TrainingSession.started_at).all()
    attempts = (
        db.query(Attempt)
        .filter(Attempt.user_id == user.id, Attempt.phase == "ask", Attempt.accuracy.isnot(None))
        .order_by(Attempt.created_at)
        .all()
    )
    levels = {r.domain: r.level for r in db.query(DomainLevel).filter_by(user_id=user.id)}

    session_day = {s.id: _day(s.started_at) for s in sessions}
    per_domain: dict[str, list[Attempt]] = defaultdict(list)
    for a in attempts:
        per_domain[a.domain].append(a)

    domains = []
    for d in Domain:
        rows = per_domain.get(d.value, [])
        by_session: dict[int, list[Attempt]] = defaultdict(list)
        for a in rows:
            by_session[a.session_id].append(a)
        series = []
        for sid, group in by_session.items():
            speeds = [a.speed for a in group if a.speed is not None]
            series.append(
                {
                    "date": session_day[sid].isoformat(),
                    "session_id": sid,
                    "accuracy": round(sum(a.accuracy or 0 for a in group) / len(group), 3),
                    "speed": round(sum(speeds) / len(speeds), 3) if speeds else None,
                    "level": group[-1].level_after or group[-1].level,
                }
            )
        recent = rows[-10:]
        latencies = [a.latency_s for a in recent if a.latency_s is not None]
        domains.append(
            {
                "domain": d.value,
                "label": DOMAIN_LABELS[d],
                "level": levels.get(d.value, 1),
                "attempts": len(rows),
                "recent_accuracy": round(sum(a.accuracy or 0 for a in recent) / len(recent), 3) if recent else None,
                "median_latency_s": round(sorted(latencies)[len(latencies) // 2], 2) if latencies else None,
                "consistency": consistency([a.latency_s for a in rows if a.latency_s is not None]),
                "series": series,
            }
        )

    completed = [s for s in sessions if s.status == "completed"]
    days = {_day(s.started_at) for s in completed}
    week_start = today - timedelta(days=6)
    minutes = 0.0
    for s in completed:
        if s.ended_at:
            minutes += (s.ended_at - s.started_at).total_seconds() / 60
    return {
        "user": {"id": user.id, "name": user.name},
        "summary": {
            "sessions_completed": len(completed),
            "sessions_this_week": sum(1 for d in days if d >= week_start),
            "day_streak": day_streak(days, today),
            "total_minutes": round(minutes),
            "last_session": max(days).isoformat() if days else None,
        },
        "domains": domains,
    }


INACTIVE_DAYS = 4


def attention_flags(progress: dict, today: date | None = None) -> list[dict]:
    """Plain-language reasons a care team member might want to check in. Rule based, not diagnostic."""
    today = today or datetime.now(UTC).date()
    flags: list[dict] = []
    last = progress["summary"]["last_session"]
    if last is None:
        flags.append({"kind": "inactive", "text": "No sessions yet"})
    else:
        idle = (today - date.fromisoformat(last)).days
        if idle >= INACTIVE_DAYS:
            flags.append({"kind": "inactive", "text": f"No session in {idle} days"})
    window = (today - timedelta(days=14)).isoformat()
    for d in progress["domains"]:
        recent = [p for p in d["series"] if p["date"] >= window]
        if len(recent) >= 2 and recent[-1]["level"] <= recent[0]["level"] - 2:
            flags.append(
                {
                    "kind": "declining",
                    "text": f"{d['label']} level down {recent[0]['level'] - recent[-1]['level']} in 2 weeks",
                }
            )
        elif d["recent_accuracy"] is not None and d["attempts"] >= 5 and d["recent_accuracy"] < 0.4:
            flags.append({"kind": "struggling", "text": f"{d['label']} accuracy {round(d['recent_accuracy'] * 100)}%"})
    return flags


def open_alerts(db: Session, patient_ids: list[int]) -> list[dict]:
    rows = (
        db.query(SafetyEvent)
        .filter(SafetyEvent.user_id.in_(patient_ids), SafetyEvent.acknowledged_by.is_(None))
        .order_by(SafetyEvent.created_at.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "user_id": r.user_id,
            "category": r.category,
            "transcript": r.transcript,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]
