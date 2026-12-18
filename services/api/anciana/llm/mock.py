"""Offline conversation provider: deterministic templates, no network. Used for tests and demos."""

from __future__ import annotations

import hashlib

from .base import FEEDBACK, TurnContext


class TemplateProvider:
    name = "mock"

    def phrase(self, script: str, required_terms: list[str], ctx: TurnContext) -> str:
        parts: list[str] = []
        if ctx.previous_result:
            options = FEEDBACK[ctx.previous_result]
            pick = int(hashlib.sha1(script.encode()).hexdigest(), 16) % len(options)
            parts.append(options[pick].format(name=ctx.user_name))
            if ctx.previous_detail:
                parts.append(ctx.previous_detail[0].upper() + ctx.previous_detail[1:] + ".")
        if ctx.fatigue:
            parts.append("We're nearly done, so take your time.")
        parts.append(script)
        return " ".join(parts)

    def judge_category(self, category: str, words: list[str]) -> list[str]:
        return []  # offline: only lexicon words count
