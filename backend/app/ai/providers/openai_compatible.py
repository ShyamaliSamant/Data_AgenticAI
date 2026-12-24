from typing import Sequence

import httpx

from app.ai.base import (
    AIMessage,
    AIProviderResponseError,
    AIResponse,
    HTTPAIProvider,
    parse_usage,
)


class OpenAICompatibleProvider(HTTPAIProvider):
    default_base_url: str

    async def generate_response(
        self,
        messages: Sequence[AIMessage],
        system_instruction: str | None = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
    ) -> AIResponse:
        self.validate_generation_request(messages, temperature, max_tokens)
        request_messages: list[dict[str, str]] = []
        if system_instruction:
            request_messages.append(
                {"role": "system", "content": system_instruction}
            )
        request_messages.extend(
            {"role": message.role, "content": message.content}
            for message in messages
        )
        response = await self.post_json(
            f"{self.base_url(self.default_base_url)}/chat/completions",
            {
                "Authorization": f"Bearer {self.provider_api_key()}",
                "Content-Type": "application/json",
            },
            {
                "model": self.configured_model(),
                "messages": request_messages,
                "temperature": temperature,
                "max_completion_tokens": max_tokens,
            },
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

        choices = payload.get("choices")
        if (
            not isinstance(choices, list)
            or not choices
            or not isinstance(choices[0], dict)
        ):
            raise AIProviderResponseError("AI provider returned an invalid response.")
        message = choices[0].get("message")
        if (
            not isinstance(message, dict)
            or not isinstance(message.get("content"), str)
        ):
            raise AIProviderResponseError("AI provider returned an invalid response.")

        finish_reason = choices[0].get("finish_reason")
        model = payload.get("model")
        return AIResponse(
            content=message["content"],
            provider=self.provider_name,
            model=model if isinstance(model, str) else self.configured_model(),
            finish_reason=finish_reason if isinstance(finish_reason, str) else None,
            usage=parse_usage(
                payload.get("usage"),
                "prompt_tokens",
                "completion_tokens",
                "total_tokens",
            ),
        )
