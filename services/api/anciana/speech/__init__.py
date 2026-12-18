"""Speech-to-text and text-to-speech.

The mock provider does no server-side speech: the app sends typed or on-device transcripts and
speaks replies with the phone's own voice. The Azure provider (see azure.py) adds real
transcription with timestamps and a natural neural voice.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol

from ..config import Settings


@dataclass
class Transcript:
    text: str
    speech_start_s: float | None = None
    """Seconds from the start of the recording to the first word: part of response latency."""
    duration_s: float | None = None


class SpeechProvider(Protocol):
    name: str
    server_tts: bool

    def transcribe(self, audio: bytes, content_type: str) -> Transcript: ...

    def synthesize(self, text: str) -> bytes | None:
        """MP3 audio, or None when the app should speak on-device."""
        ...


class NoServerSpeech:
    name = "mock"
    server_tts = False

    def transcribe(self, audio: bytes, content_type: str) -> Transcript:
        raise NotImplementedError("Server speech-to-text is off. Send a text transcript, or set SPEECH_PROVIDER=azure.")

    def synthesize(self, text: str) -> bytes | None:
        return None


def get_speech(settings: Settings) -> SpeechProvider:
    if settings.speech_provider == "azure":
        from .azure import AzureSpeech

        return AzureSpeech(settings)
    return NoServerSpeech()
