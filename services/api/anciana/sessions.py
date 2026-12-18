"""Session orchestration: plans a session, runs each voice turn, and closes with a summary.

One turn = Anciana says something (an exercise, or words to remember) and the user answers.
The engine scores and adapts; the conversation provider only phrases what is said next.
"""

from __future__ import annotations

import base64
import logging
import random
from dataclasses import dataclass, field
from datetime import datetime

from sqlalchemy.orm import Session

from . import safety
from .db import Attempt, DomainLevel, SafetyEvent, TrainingSession, User, utcnow
from .engine import (
    DOMAIN_LABELS,
    Domain,
    DomainState,
    ExerciseItem,
    adapt,
    generate,
    score,
    speed_score,
)
from .engine.adaptation import fatigue_detected
from .engine.scoring import ScoreResult, rescore_fluency
from .engine.simulate import demo_hints
from .llm import ConversationProvider, TurnContext
from .speech import SpeechProvider

log = logging.getLogger(__name__)


# ------------------------------------------------------------------ data shapes


@dataclass
class TurnOut:
    turn_id: int
    text: str
    phase: str
    domain: str
    domain_label: str
    index: int
    total: int
    time_limit_s: int | None = None
    audio_b64: str | None = None
    hints: list[str] = field(default_factory=list)
    display_text: str | None = None
    """What the screen shows. Differs from `text` when showing it would give the answer away."""


def display_text(item: ExerciseItem, phase: str, spoken: str) -> str:
    """Hide word lists on screen: reading them would turn a listening exercise into a reading one."""
    if phase == "setup":
        return "Listen carefully to the words, then say them back once."
    if item.kind == "word_recall":
        order = " in the same order" if item.answer.get("in_order") else ""
        return f"Listen carefully to the words, then repeat them back{order}."
    if item.kind == "word_recall_delayed":
        return "Tell me the words I asked you to remember earlier."
    if item.kind == "count_targets":
        return f"Listen carefully. How many {item.answer['category']} did you hear?"
    return spoken


@dataclass
class ResultOut:
    accuracy: float
    correct: bool
    domain: str
    level_before: int
    level_after: int
    reason: str
    latency_s: float | None
    detail: dict


@dataclass
class SummaryOut:
    text: str
    domains: list[dict]
    audio_b64: str | None = None


@dataclass
class AnswerOut:
    done: bool
    result: ResultOut | None = None
    next: TurnOut | None = None
    summary: SummaryOut | None = None
    safety: dict | None = None


# ------------------------------------------------------------------ levels


def load_levels(db: Session, user_id: int) -> dict[Domain, DomainLevel]:
    rows = {Domain(r.domain): r for r in db.query(DomainLevel).filter_by(user_id=user_id)}
    for d in Domain:
        if d not in rows:
            row = DomainLevel(user_id=user_id, domain=d.value, level=1, streak=0)
            db.add(row)
            rows[d] = row
    db.flush()
    return rows


# ------------------------------------------------------------------ planning


def build_plan(items_per_session: int, rng: random.Random) -> dict:
    domains = list(Domain)
    queue: list[str] = []
    while len(queue) < items_per_session:
        rng.shuffle(domains)
        queue.extend(d.value for d in domains)
    return {
        "queue": queue[:items_per_session],
        "pending_recall": None,
        "recall_after": 0,
        "served": 0,
        "total": items_per_session,
    }


def _next_entry(plan: dict, levels: dict[Domain, DomainLevel], rng: random.Random) -> tuple[ExerciseItem, str] | None:
    pending = plan.get("pending_recall")
    if pending and (plan["recall_after"] <= 0 or not plan["queue"]):
        plan["pending_recall"] = None
        return ExerciseItem.from_dict(pending), "ask"
    if not plan["queue"]:
        return None
    domain = Domain(plan["queue"].pop(0))
    if domain is Domain.MEMORY and pending and plan["queue"]:
        # one delayed recall at a time: practise something else first
        plan["queue"].insert(1, domain.value)
        domain = Domain(plan["queue"].pop(0))
    item = generate(domain, levels[domain].level, rng)
    if pending:
        plan["recall_after"] -= 1
    if item.setup_script:
        plan["pending_recall"] = item.to_dict()
        plan["recall_after"] = 1
        return item, "setup"
    return item, "ask"


# ------------------------------------------------------------------ helpers


def describe(item: ExerciseItem, result: ScoreResult) -> str | None:
    """Short plain-language note on the last answer, passed to the conversation provider."""
    d = result.detail
    if item.kind.startswith("word_recall"):
        n = len(item.answer["words"])
        got = len(d["recalled"])
        if got == n:
            return None
        missed = ", ".join(d["missed"])
        return f"you remembered {got} of {n} words; the ones missed were {missed}"
    if result.correct:
        return None
    if item.kind == "count_targets":
        return f"there were {d['expected']} {item.answer['category']}"
    if item.kind in ("shopping_change", "budget_multistep"):
        exp = d["expected"]
        return f"the answer was {int(exp) if float(exp).is_integer() else exp} dollars"
    if item.kind == "time_planning":
        h, m = d["expected"]
        return f"the answer was {h}:{m:02d}"
    if item.kind == "verbal_fluency":
        return f"you named {d['count']}, and the goal was {d['target']}"
    if "expected" in d:
        exp = d["expected"]
        if isinstance(exp, bool):
            exp = "yes" if exp else "no"
        return f"the answer was {exp}"
    return None


def _result_label(accuracy: float) -> str:
    return "correct" if accuracy >= 0.8 else "partial" if accuracy >= 0.5 else "incorrect"


def _audio(speech: SpeechProvider, text: str) -> str | None:
    if not speech.server_tts:
        return None
    try:
        audio = speech.synthesize(text)
    except Exception:
        log.exception("TTS failed; the app will speak on-device")
        return None
    return base64.b64encode(audio).decode() if audio else None


def _first_name(user: User) -> str:
    return user.name.split()[0] if user.name else "friend"


# ------------------------------------------------------------------ the session runner


class SessionRunner:
    def __init__(
        self,
        db: Session,
        llm: ConversationProvider,
        speech: SpeechProvider,
        items_per_session: int = 10,
        demo_hints: bool = True,
        rng: random.Random | None = None,
    ):
        self.db = db
        self.llm = llm
        self.speech = speech
        self.items_per_session = items_per_session
        self.with_hints = demo_hints
        self.rng = rng or random.Random()

    # -- start

    def start(self, user: User) -> tuple[TrainingSession, TurnOut]:
        for s in self.db.query(TrainingSession).filter_by(user_id=user.id, status="active"):
            s.status = "abandoned"
            s.ended_at = utcnow()
        session = TrainingSession(user_id=user.id, plan=build_plan(self.items_per_session, self.rng))
        self.db.add(session)
        self.db.flush()
        levels = load_levels(self.db, user.id)
        greeting = (
            f"Hello {_first_name(user)}, it's lovely to hear from you. "
            f"Let's warm up your mind with a few short exercises."
        )
        turn = self._serve(session, user, levels, TurnContext(_first_name(user)), lead_in=greeting)
        assert turn is not None
        self.db.commit()
        return session, turn

    # -- answer

    def answer(self, session: TrainingSession, user: User, transcript: str, latency_s: float | None) -> AnswerOut:
        attempt = (
            self.db.query(Attempt).filter_by(session_id=session.id, transcript=None).order_by(Attempt.id.desc()).first()
        )
        if attempt is None or session.status != "active":
            raise ValueError("This session has no question waiting for an answer.")
        attempt.transcript = transcript
        attempt.latency_s = latency_s
        attempt.answered_at = utcnow()

        flag = safety.screen(transcript)
        if flag:
            return self._pause_for_safety(session, user, attempt, flag)

        levels = load_levels(self.db, user.id)
        item = ExerciseItem.from_dict(attempt.item)
        name = _first_name(user)

        if attempt.phase == "setup":
            self.db.flush()
            ctx = TurnContext(name)
            nxt = self._serve(session, user, levels, ctx, lead_in="Thank you. Keep those in mind.")
            self.db.commit()
            return AnswerOut(done=False, next=nxt)

        result = score(item, transcript)
        if result.unknown_words and item.kind == "verbal_fluency":
            accepted = self.llm.judge_category(item.answer["category"], result.unknown_words)
            if accepted:
                result = rescore_fluency(item, result, accepted)

        level_row = levels[item.domain]
        state = DomainState(level_row.level, level_row.streak)
        adj = adapt(state, result.accuracy, latency_s, item.expected_latency_s)
        level_row.level, level_row.streak = state.level, state.streak

        attempt.accuracy = result.accuracy
        attempt.correct = result.correct
        attempt.speed = speed_score(latency_s, item.expected_latency_s)
        attempt.level_after = state.level
        attempt.detail = {**result.detail, "adaptation": adj.reason}
        self.db.flush()

        out = ResultOut(
            accuracy=result.accuracy,
            correct=result.correct,
            domain=item.domain.value,
            level_before=adj.old_level,
            level_after=adj.new_level,
            reason=adj.reason,
            latency_s=latency_s,
            detail=result.detail,
        )

        answered = [a for a in session.attempts if a.latency_s is not None and a.phase == "ask"]
        latencies = [a.latency_s for a in answered]
        ctx = TurnContext(
            name,
            previous_result=_result_label(result.accuracy),
            previous_detail=describe(item, result),
            fatigue=fatigue_detected(latencies, latencies),
        )
        nxt = self._serve(session, user, levels, ctx)
        if nxt is None:
            summary = self._finish(session, user, ctx)
            self.db.commit()
            return AnswerOut(done=True, result=out, summary=summary)
        self.db.commit()
        return AnswerOut(done=False, result=out, next=nxt)

    # -- internals

    def _serve(
        self,
        session: TrainingSession,
        user: User,
        levels: dict[Domain, DomainLevel],
        ctx: TurnContext,
        lead_in: str | None = None,
    ) -> TurnOut | None:
        plan = dict(session.plan)
        plan["queue"] = list(plan["queue"])
        entry = _next_entry(plan, levels, self.rng)
        if entry is None:
            session.plan = plan
            return None
        item, phase = entry
        if phase == "ask":
            plan["served"] += 1
        session.plan = plan  # reassign so SQLAlchemy persists the JSON change

        script = item.setup_script if phase == "setup" else item.script
        required = item.answer["words"] if phase == "setup" else item.required_terms
        ctx.is_setup = phase == "setup"
        text = self.llm.phrase(script, required, ctx)
        if lead_in:
            text = f"{lead_in} {text}"
        attempt = Attempt(
            session_id=session.id,
            user_id=user.id,
            phase=phase,
            domain=item.domain.value,
            level=item.level,
            item=item.to_dict(),
            prompt_text=text,
        )
        self.db.add(attempt)
        self.db.flush()
        hints: list[str] = []
        if self.with_hints:
            hints = ["Okay, " + ", ".join(item.answer["words"])] if phase == "setup" else demo_hints(item)
        return TurnOut(
            turn_id=attempt.id,
            text=text,
            phase=phase,
            domain=item.domain.value,
            domain_label=DOMAIN_LABELS[item.domain],
            index=min(plan["served"], plan["total"]),
            total=plan["total"],
            time_limit_s=item.time_limit_s if phase == "ask" else None,
            audio_b64=_audio(self.speech, text),
            hints=hints,
            display_text=display_text(item, phase, text),
        )

    def _finish(self, session: TrainingSession, user: User, ctx: TurnContext) -> SummaryOut:
        session.status = "completed"
        session.ended_at = utcnow()
        by_domain: dict[str, list[Attempt]] = {}
        for a in session.attempts:
            if a.phase == "ask" and a.accuracy is not None:
                by_domain.setdefault(a.domain, []).append(a)
        domains = []
        for d in Domain:
            rows = by_domain.get(d.value, [])
            if not rows:
                continue
            domains.append(
                {
                    "domain": d.value,
                    "label": DOMAIN_LABELS[d],
                    "attempts": len(rows),
                    "accuracy": round(sum(r.accuracy or 0 for r in rows) / len(rows), 3),
                    "level_start": rows[0].level,
                    "level_end": rows[-1].level_after,
                }
            )
        best = max(domains, key=lambda x: x["accuracy"], default=None)
        feedback = ""
        if ctx.previous_result:
            feedback = {
                "correct": "That last one was spot on. ",
                "partial": "Good effort on that last one. ",
                "incorrect": "That last one was a tricky one. ",
            }[ctx.previous_result]
        highlight = f" You did especially well on {best['label'].lower()} today." if best else ""
        text = (
            f"{feedback}That's the end of today's session, {_first_name(user)}.{highlight} "
            f"Thank you for spending this time with me. I'll see you tomorrow."
        )
        return SummaryOut(text=text, domains=domains, audio_b64=_audio(self.speech, text))

    def _pause_for_safety(
        self, session: TrainingSession, user: User, attempt: Attempt, flag: safety.SafetyFlag
    ) -> AnswerOut:
        attempt.detail = {"safety": flag.category.value}
        session.status = "paused"
        session.ended_at = utcnow()
        self.db.add(
            SafetyEvent(
                user_id=user.id,
                session_id=session.id,
                category=flag.category.value,
                transcript=attempt.transcript or "",
            )
        )
        self.db.commit()
        return AnswerOut(
            done=True,
            safety={
                "category": flag.category.value,
                "text": flag.response,
                "audio_b64": _audio(self.speech, flag.response),
            },
        )


def session_started_today(db: Session, user_id: int, now: datetime | None = None) -> bool:
    now = now or utcnow()
    start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return (
        db.query(TrainingSession)
        .filter(TrainingSession.user_id == user_id, TrainingSession.started_at >= start)
        .first()
        is not None
    )
