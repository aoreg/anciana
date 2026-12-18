from __future__ import annotations

from ..config import Settings
from .base import ConversationProvider, TurnContext, keeps_required_terms
from .mock import TemplateProvider


def get_provider(settings: Settings) -> ConversationProvider:
    if settings.llm_provider == "azure":
        from .azure_openai import AzureOpenAIProvider

        return AzureOpenAIProvider(settings)
    return TemplateProvider()


__all__ = ["ConversationProvider", "TemplateProvider", "TurnContext", "get_provider", "keeps_required_terms"]
