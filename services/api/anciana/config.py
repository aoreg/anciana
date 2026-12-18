from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All configuration comes from environment variables or services/api/.env.

    With no .env at all, the API runs fully offline: SQLite storage, a template-based
    conversation provider and no server-side speech (the app speaks on-device).
    """

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    environment: Literal["dev", "test", "prod"] = "dev"
    database_url: str = "sqlite:///./anciana.db"
    auth_secret: str = "dev-only-change-me"
    cors_origins: str = "*"
    seed_demo_data: bool = True

    # Conversation model
    llm_provider: Literal["mock", "azure"] = "mock"
    azure_openai_endpoint: str | None = None
    azure_openai_api_key: str | None = None
    azure_openai_deployment: str | None = None
    azure_openai_api_version: str = "2024-10-21"
    llm_timeout_s: float = 8.0

    # Speech
    speech_provider: Literal["mock", "azure"] = "mock"
    azure_speech_key: str | None = None
    azure_speech_region: str = "canadacentral"
    azure_speech_locale: str = "en-CA"
    azure_speech_voice: str = "en-CA-ClaraNeural"
    tts_rate: str = "-10%"
    """Slightly slower than default speech, easier for older listeners."""

    # Session shape
    items_per_session: int = 10


@lru_cache
def get_settings() -> Settings:
    return Settings()
