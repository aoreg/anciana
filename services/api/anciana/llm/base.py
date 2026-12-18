"""The conversation layer. It only turns engine output into warm speech; it never scores."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Protocol


@dataclass
class TurnContext:
    user_name: str
    previous_result: str | None = None
    """'correct', 'partial', 'incorrect', or None for the first item."""
    previous_detail: str | None = None
    """Short plain-language note about the last answer, e.g. 'recalled 4 of 5 words'."""
    is_setup: bool = False
    """True when this turn only presents words to remember for later."""
    fatigue: bool = False


class ConversationProvider(Protocol):
    name: str

    def phrase(self, script: str, required_terms: list[str], ctx: TurnContext) -> str:
        """Say `script` warmly, with feedback on the previous answer. Must keep required terms."""
        ...

    def judge_category(self, category: str, words: list[str]) -> list[str]:
        """Return the subset of `words` that genuinely belong to the fluency category."""
        ...


def keeps_required_terms(text: str, required_terms: list[str]) -> bool:
    """Guardrail for LLM output: every exercise fact must survive the rephrasing."""
    lowered = text.lower()
    for term in required_terms:
        if not re.search(rf"(?<![a-z0-9]){re.escape(term.lower())}(?![a-z0-9])", lowered):
            return False
    return True


FEEDBACK = {
    "correct": ["That's exactly right, {name}.", "Well done, {name}. Spot on.", "Perfect, {name}.", "Excellent work."],
    "partial": [
        "Good effort, {name}. You got part of it.",
        "Nice try. That was close.",
        "You're getting there, {name}.",
    ],
    "incorrect": [
        "That was a tricky one, {name}. Let's keep going.",
        "No worries at all, that one was hard.",
        "That's alright, {name}. Every try helps.",
    ],
}
