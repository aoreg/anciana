"""Anciana HTTP API."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from dataclasses import asdict
from functools import lru_cache

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from . import __version__
from .auth import current_user, hash_pin, issue_token, login_locked, record_login, require_view, verify_pin
from .config import get_settings
from .db import (
    Attempt,
    CareLink,
    CareNote,
    DomainLevel,
    SafetyEvent,
    TrainingSession,
    User,
    get_db,
    init_engine,
    session_factory,
    utcnow,
)
from .llm import ConversationProvider, get_provider
from .progress import attention_flags, open_alerts, progress_for
from .seed import seed_demo, seed_quick_accounts
from .sessions import SessionRunner
from .speech import SpeechProvider, get_speech

log = logging.getLogger("anciana")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if settings.environment == "prod" and settings.auth_secret == "dev-only-change-me":
        raise RuntimeError("Set AUTH_SECRET before running in prod")
    init_engine(settings.database_url)
    if settings.seed_demo_data:
        with session_factory()() as db:
            if seed_demo(db):
                log.info("Seeded demo accounts (PIN 1234)")
            if seed_quick_accounts(db):
                log.info("Seeded user@anciana.app and caretaker@anciana.app (PIN 123)")
    yield


app = FastAPI(title="Anciana API", version=__version__, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in get_settings().cors_origins.split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled(request, exc: Exception) -> JSONResponse:
    """Log the traceback server-side; never leak internals to the client."""
    log.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse({"detail": "Something went wrong on our side. Please try again."}, status_code=500)


@lru_cache
def llm_provider() -> ConversationProvider:
    return get_provider(get_settings())


@lru_cache
def speech_provider() -> SpeechProvider:
    return get_speech(get_settings())


def runner(
    db: Session = Depends(get_db),
    llm: ConversationProvider = Depends(llm_provider),
    speech: SpeechProvider = Depends(speech_provider),
) -> SessionRunner:
    s = get_settings()
    return SessionRunner(db, llm, speech, items_per_session=s.items_per_session, demo_hints=s.environment != "prod")


# ------------------------------------------------------------------ schemas


class LoginIn(BaseModel):
    email: EmailStr
    pin: str = Field(min_length=3, max_length=6, pattern=r"^\d+$")  # 3 digits only for seeded demo logins


class RegisterIn(LoginIn):
    pin: str = Field(min_length=4, max_length=6, pattern=r"^\d+$")
    name: str = Field(min_length=1, max_length=120)
    role: str = Field(default="senior", pattern="^(senior|caregiver|provider)$")
    birth_year: int | None = Field(default=None, ge=1900, le=2030)
    consent: bool
    settings: SettingsIn | None = None


class AnswerIn(BaseModel):
    transcript: str = Field(max_length=4000)
    response_latency_ms: int | None = Field(default=None, ge=0, le=600_000)


class SettingsIn(BaseModel):
    """Per-user preferences and profile details. Stored as JSON on the user; every field optional."""

    text_scale: float | None = Field(default=None, ge=1.0, le=2.0)
    speech_rate: float | None = Field(default=None, ge=0.5, le=1.2)
    gender: str | None = Field(default=None, pattern="^(female|male|other)$")
    weight: float | None = Field(default=None, gt=0, le=700)
    weight_unit: str | None = Field(default=None, pattern="^(kg|lb)$")
    height: float | None = Field(default=None, gt=0, le=300)
    height_unit: str | None = Field(default=None, pattern="^(cm|ft)$")
    contact_name: str | None = Field(default=None, max_length=120)
    contact_phone: str | None = Field(default=None, max_length=40, pattern=r"^[0-9+()\-. ]*$")
    contact_email: EmailStr | None = None
    target_date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class ProfileIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    birth_year: int | None = Field(default=None, ge=1900, le=2030)


class NoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


class LinkIn(BaseModel):
    patient_email: EmailStr
    relationship_label: str = ""


def user_out(u: User) -> dict:
    return {
        "id": u.id,
        "name": u.name,
        "email": u.email,
        "role": u.role,
        "birth_year": u.birth_year,
        "joined": u.created_at.date().isoformat() if u.created_at else None,
        "settings": u.settings or {},
    }


# ------------------------------------------------------------------ meta


@app.get("/health")
def health(
    llm: ConversationProvider = Depends(llm_provider),
    speech: SpeechProvider = Depends(speech_provider),
    db: Session = Depends(get_db),
) -> dict:
    db.execute(text("SELECT 1"))  # fails loudly if the database is unreachable
    return {"ok": True, "version": __version__, "llm": llm.name, "speech": speech.name, "server_tts": speech.server_tts}


# ------------------------------------------------------------------ auth


@app.post("/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)) -> dict:
    email = body.email.lower()
    if login_locked(email):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many tries. Please wait 15 minutes.")
    user = db.query(User).filter_by(email=email).first()
    ok = user is not None and verify_pin(body.pin, user.pin_hash)
    record_login(email, ok)
    if not ok:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email or PIN not recognised")
    return {"token": issue_token(user.id), "user": user_out(user)}


@app.post("/auth/register", status_code=201)
def register(body: RegisterIn, db: Session = Depends(get_db)) -> dict:
    if not body.consent:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Consent is required to continue")
    if db.query(User).filter_by(email=body.email.lower()).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    user = User(
        email=body.email.lower(),
        name=body.name,
        role=body.role,
        birth_year=body.birth_year,
        pin_hash=hash_pin(body.pin),
        consented_at=utcnow(),
        settings=body.settings.model_dump(exclude_none=True, mode="json") if body.settings else {},
    )
    db.add(user)
    db.commit()
    return {"token": issue_token(user.id), "user": user_out(user)}


@app.get("/me")
def me(user: User = Depends(current_user)) -> dict:
    return user_out(user)


@app.patch("/me")
def update_profile(body: ProfileIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    for key, value in body.model_dump(exclude_none=True).items():
        setattr(user, key, value)
    db.commit()
    return user_out(user)


@app.patch("/me/settings")
def update_settings(body: SettingsIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    merged = {**(user.settings or {}), **body.model_dump(exclude_none=True, mode="json")}
    user.settings = merged
    db.add(user)
    db.commit()
    return user_out(user)


@app.delete("/me", status_code=204)
def delete_me(user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    """Delete my account and all my data (PIPEDA right to withdraw consent)."""
    for model in (Attempt, SafetyEvent, TrainingSession):
        db.query(model).filter_by(user_id=user.id).delete()
    db.query(CareNote).filter((CareNote.patient_id == user.id) | (CareNote.author_id == user.id)).delete()
    db.query(CareLink).filter((CareLink.patient_id == user.id) | (CareLink.member_id == user.id)).delete()
    db.query(DomainLevel).filter_by(user_id=user.id).delete()
    db.delete(user)
    db.commit()


# ------------------------------------------------------------------ sessions


def _own_session(db: Session, user: User, session_id: int) -> TrainingSession:
    session = db.get(TrainingSession, session_id)
    if session is None or session.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Session not found")
    return session


@app.post("/sessions", status_code=201)
def start_session(user: User = Depends(current_user), run: SessionRunner = Depends(runner)) -> dict:
    if user.role != "senior":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only participants can start sessions")
    session, turn = run.start(user)
    return {"session_id": session.id, "turn": asdict(turn)}


@app.post("/sessions/{session_id}/answer")
def answer(
    session_id: int, body: AnswerIn, user: User = Depends(current_user), run: SessionRunner = Depends(runner)
) -> dict:
    session = _own_session(run.db, user, session_id)
    latency = body.response_latency_ms / 1000 if body.response_latency_ms is not None else None
    try:
        out = run.answer(session, user, body.transcript, latency)
    except ValueError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e)) from e
    return asdict(out)


@app.post("/sessions/{session_id}/answer/audio")
def answer_audio(
    session_id: int,
    audio: UploadFile = File(...),
    response_latency_ms: int | None = Form(default=None),
    user: User = Depends(current_user),
    run: SessionRunner = Depends(runner),
    speech: SpeechProvider = Depends(speech_provider),
) -> dict:
    session = _own_session(run.db, user, session_id)
    data = audio.file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Recording too long")
    try:
        transcript = speech.transcribe(data, audio.content_type or "application/octet-stream")
    except NotImplementedError as e:
        raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, str(e)) from e
    except Exception as e:
        log.exception("Transcription failed")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Could not transcribe that recording") from e
    latency = None
    if response_latency_ms is not None:
        latency = response_latency_ms / 1000 + (transcript.speech_start_s or 0)
    try:
        out = run.answer(session, user, transcript.text, latency)
    except ValueError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e)) from e
    return {"transcript": transcript.text, **asdict(out)}


@app.post("/sessions/{session_id}/end")
def end_session(session_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    session = _own_session(db, user, session_id)
    if session.status == "active":
        session.status = "ended_early"
        session.ended_at = utcnow()
        db.commit()
    return {"status": session.status}


# ------------------------------------------------------------------ progress


@app.get("/progress")
def my_progress(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return progress_for(db, user)


# ------------------------------------------------------------------ caregiver / provider


@app.get("/patients")
def patients(user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    links = db.query(CareLink).filter_by(member_id=user.id).all()
    ids = [link.patient_id for link in links]
    out = []
    for link in links:
        patient = db.get(User, link.patient_id)
        if patient is None:
            continue
        prog = progress_for(db, patient)
        out.append(
            {
                "id": patient.id,
                "name": patient.name,
                "birth_year": patient.birth_year,
                "relationship": link.relationship_label,
                "summary": prog["summary"],
                "levels": {d["domain"]: d["level"] for d in prog["domains"]},
                "recent_accuracy": {d["domain"]: d["recent_accuracy"] for d in prog["domains"]},
                "flags": attention_flags(prog),
            }
        )
    return {"patients": out, "alerts": open_alerts(db, ids)}


@app.post("/patients/link", status_code=201)
def link_patient(body: LinkIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    """PLACEHOLDER: links immediately. Real version sends the senior a consent request first."""
    if user.role not in ("caregiver", "provider"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only caregivers and providers can link")
    patient = db.query(User).filter_by(email=body.patient_email.lower(), role="senior").first()
    if patient is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No participant with that email")
    if not db.query(CareLink).filter_by(patient_id=patient.id, member_id=user.id).first():
        db.add(CareLink(patient_id=patient.id, member_id=user.id, relationship_label=body.relationship_label))
        db.commit()
    return {"patient_id": patient.id}


@app.get("/patients/{patient_id}/progress")
def patient_progress(patient_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    require_view(db, user, patient_id)
    patient = db.get(User, patient_id)
    assert patient is not None
    return progress_for(db, patient)


@app.get("/patients/{patient_id}/sessions")
def patient_sessions(
    patient_id: int, limit: int = 20, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> dict:
    require_view(db, user, patient_id)
    sessions = (
        db.query(TrainingSession)
        .filter_by(user_id=patient_id)
        .order_by(TrainingSession.started_at.desc())
        .limit(min(limit, 100))
        .all()
    )
    out = []
    for s in sessions:
        turns = [
            {
                "id": a.id,
                "phase": a.phase,
                "domain": a.domain,
                "level": a.level,
                "prompt": a.prompt_text,
                "transcript": a.transcript,
                "accuracy": a.accuracy,
                "latency_s": a.latency_s,
                "level_after": a.level_after,
                "note": (a.detail or {}).get("adaptation") or (a.detail or {}).get("safety"),
            }
            for a in s.attempts
        ]
        scored = [a.accuracy for a in s.attempts if a.accuracy is not None]
        out.append(
            {
                "id": s.id,
                "status": s.status,
                "started_at": s.started_at.isoformat(),
                "ended_at": s.ended_at.isoformat() if s.ended_at else None,
                "accuracy": round(sum(scored) / len(scored), 3) if scored else None,
                "turns": turns,
            }
        )
    return {"sessions": out}


def _require_care_team(db: Session, user: User, patient_id: int) -> None:
    if user.id == patient_id or user.role not in ("caregiver", "provider"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Care team only")
    require_view(db, user, patient_id)


def note_out(db: Session, note: CareNote) -> dict:
    author = db.get(User, note.author_id)
    return {
        "id": note.id,
        "text": note.text,
        "created_at": note.created_at.isoformat(),
        "author": author.name if author else "Former team member",
        "author_role": author.role if author else None,
    }


@app.get("/patients/{patient_id}/notes")
def list_notes(patient_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    _require_care_team(db, user, patient_id)
    notes = db.query(CareNote).filter_by(patient_id=patient_id).order_by(CareNote.created_at.desc()).all()
    return {"notes": [note_out(db, n) for n in notes]}


@app.post("/patients/{patient_id}/notes", status_code=201)
def add_note(patient_id: int, body: NoteIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    _require_care_team(db, user, patient_id)
    note = CareNote(patient_id=patient_id, author_id=user.id, text=body.text.strip())
    db.add(note)
    db.commit()
    return note_out(db, note)


@app.post("/alerts/{alert_id}/acknowledge")
def acknowledge_alert(alert_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    event = db.get(SafetyEvent, alert_id)
    if event is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Alert not found")
    require_view(db, user, event.user_id)
    event.acknowledged_by = user.id
    db.commit()
    return {"ok": True}
