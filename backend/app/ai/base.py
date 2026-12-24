import asyncio
import math
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Literal, Protocol, Sequence

import httpx
from pydantic import BaseModel, ConfigDict, Field

from app.core.config import Settings


class AIProviderError(Exception):
    """Base class for safe, provider-neutral AI errors."""


class AIProviderConfigurationError(AIProviderError):
    pass


class AIProviderAuthenticationError(AIProviderError):
    pass


class AIProviderRequestError(AIProviderError):
    pass


class AIProviderRateLimitError(AIProviderError):
    pass


class AIProviderUnavailableError(AIProviderError):
    pass


class AIProviderResponseError(AIProviderError):
    pass


class AIMessage(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1)


@dataclass(frozen=True, slots=True)
class AIUsage:
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    total_tokens: int | None = None


@dataclass(frozen=True, slots=True)
class AIResponse:
    content: str
    provider: str
    model: str
    finish_reason: str | None = None
    usage: AIUsage | None = None


class AIProvider(Protocol):
    async def generate_response(
        self,
        messages: Sequence[AIMessage],
        system_instruction: str | None = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
    ) -> AIResponse: ...


class HTTPAIProvider(ABC):
    provider_name: str

    def __init__(
        self,
        config: Settings,
        http_client: httpx.AsyncClient | None = None,
    ) -> None:
        self.config = config
        self._http_client = http_client

    @abstractmethod
    async def generate_response(
        self,
        messages: Sequence[AIMessage],
        system_instruction: str | None = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
    ) -> AIResponse: ...

    def validate_generation_request(
        self,
        messages: Sequence[AIMessage],
        temperature: float,
        max_tokens: int,
    ) -> None:
        if not messages:
            raise AIProviderRequestError("At least one message is required.")
        if not math.isfinite(temperature) or not 0 <= temperature <= 2:
            raise AIProviderRequestError("Temperature must be between 0 and 2.")
        if (
            not isinstance(max_tokens, int)
            or isinstance(max_tokens, bool)
            or max_tokens <= 0
        ):
            raise AIProviderRequestError("max_tokens must be a positive integer.")

    async def post_json(
        self,
        url: str,
        headers: dict[str, str],
        payload: dict[str, object],
    ) -> httpx.Response:
        if self._http_client is not None:
            return await self._post_with_retries(
                self._http_client, url, headers, payload
            )

        timeout = self.config.ai_timeout_seconds
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=False) as client:
            return await self._post_with_retries(client, url, headers, payload)

    async def _post_with_retries(
        self,
        client: httpx.AsyncClient,
        url: str,
        headers: dict[str, str],
        payload: dict[str, object],
    ) -> httpx.Response:
        for attempt in range(self.config.ai_max_retries + 1):
            try:
                response = await client.post(
                    url,
                    headers=headers,
                    json=payload,
                    timeout=self.config.ai_timeout_seconds,
                    follow_redirects=False,
                )
            except httpx.TransportError:
                if attempt < self.config.ai_max_retries:
                    await self._wait_before_retry(attempt)
                    continue
                raise AIProviderUnavailableError(
                    "AI provider is temporarily unavailable."
                ) from None

            status_code = response.status_code
            if status_code < 300:
                return response
            if status_code in {408, 429} or status_code >= 500:
                if attempt < self.config.ai_max_retries:
                    await self._wait_before_retry(attempt)
                    continue
                if status_code == 429:
                    raise AIProviderRateLimitError(
                        "AI provider rate limit exceeded."
                    )
                raise AIProviderUnavailableError(
                    "AI provider is temporarily unavailable."
                )
            if status_code in {401, 403}:
                raise AIProviderAuthenticationError(
                    "AI provider authentication failed."
                )
            raise AIProviderRequestError("AI provider rejected the request.")

        raise AIProviderUnavailableError("AI provider is temporarily unavailable.")

    async def _wait_before_retry(self, attempt: int) -> None:
        await asyncio.sleep(min(0.25 * (2**attempt), 2.0))

    def provider_api_key(self) -> str:
        if self.config.ai_api_key is None:
            raise AIProviderConfigurationError(
                "AI_API_KEY is required when AI_PROVIDER is configured."
            )
        return self.config.ai_api_key.get_secret_value()

    def configured_model(self) -> str:
        if self.config.ai_model is None:
            raise AIProviderConfigurationError(
                "AI_MODEL is required when AI_PROVIDER is configured."
            )
        return self.config.ai_model

    def base_url(self, default_url: str) -> str:
        return (self.config.ai_base_url or default_url).rstrip("/")


def parse_token_count(value: object) -> int | None:
    if isinstance(value, int) and not isinstance(value, bool) and value >= 0:
        return value
    return None


def parse_usage(
    payload: object,
    prompt_key: str,
    completion_key: str,
    total_key: str,
) -> AIUsage | None:
    if not isinstance(payload, dict):
        return None
    usage = AIUsage(
        prompt_tokens=parse_token_count(payload.get(prompt_key)),
        completion_tokens=parse_token_count(payload.get(completion_key)),
        total_tokens=parse_token_count(payload.get(total_key)),
    )
    if all(
        count is None
        for count in (
            usage.prompt_tokens,
            usage.completion_tokens,
            usage.total_tokens,
        )
    ):
        return None
    return usage
