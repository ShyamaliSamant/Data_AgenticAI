from typing import Sequence
from urllib.parse import quote

import httpx

from app.ai.base import (
    AIMessage,
    AIProviderResponseError,
    AIResponse,
    HTTPAIProvider,
    parse_usage,
)


class GeminiProvider(HTTPAIProvider):
    provider_name = "gemini"
    default_base_url = "https://generativelanguage.googleapis.com/v1beta"

    async def generate_response(
        self,
        messages: Sequence[AIMessage],
        system_instruction: str | None = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
    ) -> AIResponse:
        self.validate_generation_request(messages, temperature, max_tokens)
        payload: dict[str, object] = {
            "contents": [
                {
                    "role": "model" if message.role == "assistant" else "user",
                    "parts": [{"text": message.content}],
                }
                for message in messages
            ],
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens,
            },
        }
        if system_instruction:
            payload["systemInstruction"] = {
                "parts": [{"text": system_instruction}]
            }

        model = quote(self.configured_model(), safe="")
        response = await self.post_json(
            f"{self.base_url(self.default_base_url)}/models/{model}:generateContent",
            {
                "x-goog-api-key": self.provider_api_key(),
                "Content-Type": "application/json",
            },
            payload,
        )
        return self._normalize_response(response)

    def _normalize_response(self, response: httpx.Response) -> AIResponse:
        try:
            payload = response.json()
        except ValueError:
            raise AIProviderResponseError(
                "AI provider returned an invalid response."
            ) from None
        if not isinstance(payload, dict):
            raise AIProviderResponseError("AI provider returned an invalid response.")

        candidates = payload.get("candidates")
        if (
            not isinstance(candidates, list)
            or not candidates
            or not isinstance(candidates[0], dict)
        ):
            raise AIProviderResponseError("AI provider returned an invalid response.")
        content = candidates[0].get("content")
        parts = content.get("parts") if isinstance(content, dict) else None
        if not isinstance(parts, list):
            raise AIProviderResponseError("AI provider returned an invalid response.")
        text = "".join(
            part["text"]
            for part in parts
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        )
        if not text:
            raise AIProviderResponseError("AI provider returned an invalid response.")

        finish_reason = candidates[0].get("finishReason")
        model = payload.get("modelVersion")
        return AIResponse(
            content=text,
            provider=self.provider_name,
            model=model if isinstance(model, str) else self.configured_model(),
            finish_reason=finish_reason if isinstance(finish_reason, str) else None,
            usage=parse_usage(
                payload.get("usageMetadata"),
                "promptTokenCount",
                "candidatesTokenCount",
                "totalTokenCount",
            ),
        )
