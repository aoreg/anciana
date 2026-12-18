"""Azure AI Speech over REST.

PLACEHOLDER until keys are set up (see docs/SETUP-KEYS.md): written against Azure's documented
REST APIs but not yet run against a live resource. Verify both calls in the setup session.

- Speech-to-text uses the fast transcription API, which accepts the compressed audio phones
  record (AAC/M4A, WebM, MP3, WAV) and returns word offsets for measuring response latency.
- Text-to-speech uses the neural voice REST endpoint with SSML, slowed slightly for clarity.
"""

from __future__ import annotations

import json
from xml.sax.saxutils import escape

import httpx

from ..config import Settings
from . import Transcript

STT_API_VERSION = "2024-11-15"


class AzureSpeech:
    name = "azure"
    server_tts = True

    def __init__(self, settings: Settings):
        if not settings.azure_speech_key:
            raise ValueError("AZURE_SPEECH_KEY is required when SPEECH_PROVIDER=azure")
        self._key = settings.azure_speech_key
        self._region = settings.azure_speech_region
        self._locale = settings.azure_speech_locale
        self._voice = settings.azure_speech_voice
        self._rate = settings.tts_rate
        self._http = httpx.Client(timeout=20)

    def transcribe(self, audio: bytes, content_type: str) -> Transcript:
        url = (
            f"https://{self._region}.api.cognitive.microsoft.com/speechtotext/"
            f"transcriptions:transcribe?api-version={STT_API_VERSION}"
        )
        definition = {"locales": [self._locale], "profanityFilterMode": "None"}
        resp = self._http.post(
            url,
            headers={"Ocp-Apim-Subscription-Key": self._key},
            files={
                "audio": ("answer", audio, content_type),
                "definition": (None, json.dumps(definition), "application/json"),
            },
        )
        resp.raise_for_status()
        body = resp.json()
        phrases = body.get("phrases", [])
        text = " ".join(p.get("text", "") for p in phrases).strip()
        if not text:
            text = " ".join(c.get("text", "") for c in body.get("combinedPhrases", [])).strip()
        start = phrases[0].get("offsetMilliseconds") / 1000 if phrases else None
        duration = body.get("durationMilliseconds")
        return Transcript(text=text, speech_start_s=start, duration_s=duration / 1000 if duration else None)

    def synthesize(self, text: str) -> bytes | None:
        url = f"https://{self._region}.tts.speech.microsoft.com/cognitiveservices/v1"
        ssml = (
            f"<speak version='1.0' xml:lang='{self._locale}'>"
            f"<voice name='{self._voice}'><prosody rate='{self._rate}'>{escape(text)}</prosody>"
            f"</voice></speak>"
        )
        resp = self._http.post(
            url,
            headers={
                "Ocp-Apim-Subscription-Key": self._key,
                "Content-Type": "application/ssml+xml",
                "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
                "User-Agent": "anciana-api",
            },
            content=ssml.encode(),
        )
        resp.raise_for_status()
        return resp.content
