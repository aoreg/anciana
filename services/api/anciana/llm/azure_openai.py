"""Azure OpenAI conversation provider.

PLACEHOLDER until keys are set up (see docs/SETUP-KEYS.md). The code path is complete, but it
has not yet been run against a live deployment. Any failure, timeout, or output that drops an
exercise fact falls back to the offline templates, so a session never breaks mid-way.
"""

from __future__ import annotations

import json
import logging

from ..config import Settings
from .base import TurnContext, keeps_required_terms
from .mock import TemplateProvider

log = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are Anciana, a warm, patient companion who guides older adults through \
short brain exercises by voice. Many users are recovering from a fall.

Each turn you receive the exercise text to say and how the user did on the previous one.
Write what you will say out loud:
- Start with one short, sincere sentence of feedback on the previous answer, if there was one.
  Be encouraging but honest; never call a wrong answer right.
- Then present the exercise. Keep every word, number and name from the exercise text exactly
  as written, in the same order. Write numbers as digits, as they appear in the exercise text.
- Plain spoken English, short sentences, no lists, no emoji, no markdown.
- Never give medical advice or diagnoses. Never mention scores, levels or difficulty.
- At most 70 words."""

JUDGE_PROMPT = """You check a word game. Category: {category}.
For each word, decide whether it is a real member of the category. Be fair to regional and
older terms. Reply with JSON only: {{"accepted": ["word", ...]}}.
Words: {words}"""


class AzureOpenAIProvider:
    name = "azure"

    def __init__(self, settings: Settings):
        from openai import AzureOpenAI  # imported lazily so the mock path needs no SDK config

        self._deployment = settings.azure_openai_deployment
        self._client = AzureOpenAI(
            azure_endpoint=settings.azure_openai_endpoint,
            api_key=settings.azure_openai_api_key,
            api_version=settings.azure_openai_api_version,
            timeout=settings.llm_timeout_s,
            max_retries=1,
        )
        self._fallback = TemplateProvider()

    def phrase(self, script: str, required_terms: list[str], ctx: TurnContext) -> str:
        user = {
            "user_name": ctx.user_name,
            "previous_result": ctx.previous_result,
            "previous_detail": ctx.previous_detail,
            "user_seems_tired": ctx.fatigue,
            "exercise_text": script,
        }
        try:
            resp = self._client.chat.completions.create(
                model=self._deployment,
                messages=[{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": json.dumps(user)}],
                max_tokens=220,
            )
            text = (resp.choices[0].message.content or "").strip()
        except Exception:  # network, auth, quota, content filter
            log.exception("Azure OpenAI phrase failed; using template")
            return self._fallback.phrase(script, required_terms, ctx)
        if not text or not keeps_required_terms(text, required_terms):
            log.warning("LLM output dropped exercise facts; using template")
            return self._fallback.phrase(script, required_terms, ctx)
        return text

    def judge_category(self, category: str, words: list[str]) -> list[str]:
        if not words:
            return []
        try:
            resp = self._client.chat.completions.create(
                model=self._deployment,
                messages=[{"role": "user", "content": JUDGE_PROMPT.format(category=category, words=", ".join(words))}],
                response_format={"type": "json_object"},
                max_tokens=200,
            )
            accepted = json.loads(resp.choices[0].message.content or "{}").get("accepted", [])
        except Exception:
            log.exception("Azure OpenAI judge failed; counting lexicon words only")
            return []
        allowed = {w.lower() for w in words}
        return [w.lower() for w in accepted if isinstance(w, str) and w.lower() in allowed]
