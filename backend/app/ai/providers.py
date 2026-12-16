"""Provider-independent LLM access.

Each provider implements `generate_json(system, user, schema_hint)` and returns a
parsed dict. The caller validates the dict with Pydantic. Keys live only on the
server; they are never sent to the browser.
"""
from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Any, Protocol

import httpx

from app.config import Settings, get_settings

log = logging.getLogger("interviewx.ai")


class AIError(Exception):
    """Raised when the provider fails after retries (caller falls back)."""


class QuotaExceeded(AIError):
    pass


class Provider(Protocol):
    name: str

    async def generate_json(self, system: str, user: str, max_tokens: int | None = None) -> dict[str, Any]: ...


def _extract_json(text: str) -> dict[str, Any]:
    text = text.strip()
    # Strip markdown fences if a model adds them.
    fence = re.match(r"^```(?:json)?\s*(.*?)\s*```$", text, re.S)
    if fence:
        text = fence.group(1)
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start == -1 or end <= start:
            raise AIError("Model did not return JSON")
        data = json.loads(text[start : end + 1])
    if not isinstance(data, dict):
        raise AIError("Model JSON was not an object")
    return data


async def _with_retries(fn, retries: int):
    delay = 0.8
    last: Exception | None = None
    for attempt in range(retries + 1):
        try:
            return await fn()
        except QuotaExceeded:
            raise
        except (httpx.HTTPError, AIError, json.JSONDecodeError) as e:  # transient or malformed
            last = e
            log.warning("AI attempt %s failed: %s", attempt + 1, e)
            if attempt < retries:
                await asyncio.sleep(delay)
                delay *= 2
    raise AIError(str(last))


class GeminiProvider:
    name = "gemini"

    def __init__(self, s: Settings):
        self.s = s

    async def generate_json(self, system: str, user: str, max_tokens: int | None = None) -> dict[str, Any]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.s.gemini_model}:generateContent"
        body = {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": user}]}],
            "generationConfig": {
                "temperature": 0.6,
                "maxOutputTokens": max_tokens or self.s.ai_max_output_tokens,
                "responseMimeType": "application/json",
            },
        }

        async def call():
            async with httpx.AsyncClient(timeout=self.s.ai_timeout_seconds) as client:
                r = await client.post(url, json=body, headers={"x-goog-api-key": self.s.gemini_api_key})
            if r.status_code == 429:
                raise QuotaExceeded("Gemini quota exhausted")
            if r.status_code >= 400:
                raise AIError(f"Gemini HTTP {r.status_code}: {r.text[:200]}")
            data = r.json()
            try:
                parts = data["candidates"][0]["content"]["parts"]
                text = "".join(p.get("text", "") for p in parts)
            except (KeyError, IndexError):
                raise AIError("Empty Gemini response")
            return _extract_json(text)

        return await _with_retries(call, self.s.ai_max_retries)


class OpenAIProvider:
    name = "openai"

    def __init__(self, s: Settings):
        self.s = s

    async def generate_json(self, system: str, user: str, max_tokens: int | None = None) -> dict[str, Any]:
        body = {
            "model": self.s.openai_model,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
            "temperature": 0.6,
            "max_tokens": max_tokens or self.s.ai_max_output_tokens,
            "response_format": {"type": "json_object"},
        }

        async def call():
            async with httpx.AsyncClient(timeout=self.s.ai_timeout_seconds) as client:
                r = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    json=body,
                    headers={"Authorization": f"Bearer {self.s.openai_api_key}"},
                )
            if r.status_code == 429:
                raise QuotaExceeded("OpenAI quota exhausted")
            if r.status_code >= 400:
                raise AIError(f"OpenAI HTTP {r.status_code}: {r.text[:200]}")
            return _extract_json(r.json()["choices"][0]["message"]["content"])

        return await _with_retries(call, self.s.ai_max_retries)


def get_provider(settings: Settings | None = None) -> Provider | None:
    """Return the configured live provider, or None for demo mode."""
    s = settings or get_settings()
    p = s.resolved_provider
    if p == "gemini":
        return GeminiProvider(s)
    if p == "openai":
        return OpenAIProvider(s)
    return None
