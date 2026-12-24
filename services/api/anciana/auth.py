"""Minimal auth: email + 4-6 digit PIN (easier than passwords for older users), signed tokens.

PLACEHOLDER for the demo. Before real users, replace with Microsoft Entra External ID or
phone-number sign-in (see the plan doc).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
from collections import defaultdict, deque

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import get_settings
from .db import CareLink, User, get_db

TOKEN_TTL_S = 30 * 24 * 3600
MAX_FAILED_LOGINS = 5
LOCKOUT_WINDOW_S = 15 * 60
_failed_logins: dict[str, deque[float]] = defaultdict(deque)
_bearer = HTTPBearer(auto_error=False)


def hash_pin(pin: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.scrypt(pin.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"{salt.hex()}:{digest.hex()}"


def verify_pin(pin: str, stored: str) -> bool:
    salt_hex, digest_hex = stored.split(":")
    digest = hashlib.scrypt(pin.encode(), salt=bytes.fromhex(salt_hex), n=2**14, r=8, p=1)
    return hmac.compare_digest(digest.hex(), digest_hex)


def login_locked(email: str, now: float | None = None) -> bool:
    """A 4-digit PIN has only 10,000 values, so repeated failures lock the account for a while.
    In-process memory: fine for one API instance; move to Redis or the database when scaling out."""
    now = now or time.time()
    attempts = _failed_logins[email]
    while attempts and attempts[0] < now - LOCKOUT_WINDOW_S:
        attempts.popleft()
    return len(attempts) >= MAX_FAILED_LOGINS


def record_login(email: str, ok: bool) -> None:
    if ok:
        _failed_logins.pop(email, None)
    else:
        _failed_logins[email].append(time.time())


def _sign(payload: bytes) -> str:
    key = get_settings().auth_secret.encode()
    return base64.urlsafe_b64encode(hmac.new(key, payload, hashlib.sha256).digest()).decode().rstrip("=")


def issue_token(user_id: int) -> str:
    payload = (
        base64.urlsafe_b64encode(json.dumps({"uid": user_id, "exp": int(time.time()) + TOKEN_TTL_S}).encode())
        .decode()
        .rstrip("=")
    )
    return f"{payload}.{_sign(payload.encode())}"


def read_token(token: str) -> int | None:
    try:
        payload, sig = token.split(".")
        if not hmac.compare_digest(sig, _sign(payload.encode())):
            return None
        data = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        if data["exp"] < time.time():
            return None
        return int(data["uid"])
    except (ValueError, KeyError, json.JSONDecodeError):
        return None


def current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    uid = read_token(creds.credentials) if creds else None
    user = db.get(User, uid) if uid else None
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Sign in required")
    return user


def can_view(db: Session, viewer: User, patient_id: int) -> bool:
    if viewer.id == patient_id:
        return True
    return db.query(CareLink).filter_by(patient_id=patient_id, member_id=viewer.id).first() is not None


def require_view(db: Session, viewer: User, patient_id: int) -> None:
    if not can_view(db, viewer, patient_id):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not linked to this person")
