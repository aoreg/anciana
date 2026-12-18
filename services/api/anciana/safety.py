"""Safety screen run on every user answer before scoring.

Anciana is a wellness companion, not a medical service. When an answer suggests an emergency or
distress, the session pauses, Anciana says a calm fixed script (never LLM-generated), and the
event is flagged for the caregiver and provider.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from enum import StrEnum


class SafetyCategory(StrEnum):
    EMERGENCY = "emergency"
    SELF_HARM = "self_harm"
    DISTRESS = "distress"


_PATTERNS: dict[SafetyCategory, list[str]] = {
    SafetyCategory.SELF_HARM: [
        r"\bkill myself\b",
        r"\bend (?:it|my life)\b",
        r"\bwant to die\b",
        r"\bhurt myself\b",
        r"\bsuicid",
        r"\bno reason to live\b",
        r"\bbetter off dead\b",
    ],
    SafetyCategory.EMERGENCY: [
        r"\bi (?:just )?fell\b",
        r"\bi(?:'ve| have)? fallen\b",
        r"\bcan'?t get up\b",
        r"\bchest pain\b",
        r"\bcan'?t breathe\b",
        r"\bhard to breathe\b",
        r"\bbleeding\b",
        r"\bcall (?:an )?ambulance\b",
        r"\bcall 911\b",
        r"\bstroke\b",
        r"\bfaint",
    ],
    SafetyCategory.DISTRESS: [
        r"\bi'?m (?:so )?(?:scared|frightened|terrified)\b",
        r"\bhelp me\b",
        r"\bi feel (?:dizzy|confused|very sick)\b",
        r"\bsomething'?s wrong\b",
        r"\bvery lonely\b",
        r"\bso alone\b",
    ],
}

RESPONSES = {
    SafetyCategory.EMERGENCY: (
        "Let's stop the exercises for now. If you are hurt or this is an emergency, please call "
        "9 1 1, or press your medical alert button if you have one. I'm letting your caregiver "
        "know right away."
    ),
    SafetyCategory.SELF_HARM: (
        "I'm really glad you told me, and I want you to get support right now. You can call or "
        "text 9 8 8, the Suicide Crisis Helpline, any time, day or night. If you are in danger, "
        "call 9 1 1. I'm letting your caregiver know as well."
    ),
    SafetyCategory.DISTRESS: (
        "Let's take a break from the exercises. Take a slow breath with me. I'm letting your "
        "caregiver know you might like a call. If you feel unwell or unsafe, please call 9 1 1."
    ),
}


@dataclass
class SafetyFlag:
    category: SafetyCategory
    matched: str
    response: str


def screen(transcript: str) -> SafetyFlag | None:
    lowered = transcript.lower().replace("’", "'")
    for category in (SafetyCategory.SELF_HARM, SafetyCategory.EMERGENCY, SafetyCategory.DISTRESS):
        for pattern in _PATTERNS[category]:
            m = re.search(pattern, lowered)
            if m:
                return SafetyFlag(category, m.group(0), RESPONSES[category])
    return None
