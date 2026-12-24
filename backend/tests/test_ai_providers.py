import asyncio
import json

import httpx
import pytest
from pydantic import SecretStr, ValidationError

from app.ai.base import (
    AIMessage,
    AIProviderAuthenticationError,
    AIProviderConfigurationError,
    AIProviderRequestError,
    AIResponse,
)
from app.ai.factory import create_ai_provider
from app.ai.providers import GeminiProvider, GroqProvider, OpenAIProvider
from app.core.config import Settings

PROVIDER_TYPES = {
    "gemini": GeminiProvider,
    "groq": GroqProvider,
    "openai": OpenAIProvider,
}


def build_settings(
    provider: str,
    *,
    api_key: str = "test-provider-key",
    model: str = "test-model",
    **overrides: object,
) -> Settings:
    return Settings(
        _env_file=None,
        ai_provider=provider,
        ai_api_key=SecretStr(api_key),
        ai_model=model,
        **overrides,
    )


@pytest.mark.parametrize("provider", ["gemini", "groq", "openai"])
def test_settings_accept_each_supported_provider(provider: str) -> None:
    config = build_settings(provider)

    assert config.ai_provider == provider
    assert config.ai_model == "test-model"


def test_settings_reject_unsupported_provider() -> None:
    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            ai_provider="unsupported",
            ai_api_key="test-provider-key",
            ai_model="test-model",
        )


def test_enabled_provider_requires_api_key_and_model() -> None:
    with pytest.raises(ValidationError, match="AI_API_KEY is required"):
        Settings(_env_file=None, ai_provider="gemini", ai_model="test-model")
    with pytest.raises(ValidationError, match="AI_MODEL is required"):
        Settings(
            _env_file=None,
            ai_provider="gemini",
            ai_api_key="test-provider-key",
        )


def test_api_key_is_masked_in_settings_representation() -> None:
    config = build_settings("openai", api_key="private-provider-key")

    assert "private-provider-key" not in repr(config)
    assert str(config.ai_api_key) == "**********"


@pytest.mark.parametrize("timeout", [0, -1, 121])
def test_settings_reject_invalid_timeout(timeout: float) -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, ai_timeout_seconds=timeout)


@pytest.mark.parametrize("retries", [-1, 6])
def test_settings_reject_invalid_retry_count(retries: int) -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, ai_max_retries=retries)


def test_custom_base_url_must_use_the_provider_host() -> None:
    with pytest.raises(ValidationError, match="AI_BASE_URL"):
        build_settings("openai", ai_base_url="https://example.invalid/v1")

    config = build_settings(
        "openai",
        ai_base_url="https://api.openai.com/v1",
    )
    assert config.ai_base_url == "https://api.openai.com/v1"


@pytest.mark.parametrize(
    "base_url",
    [
        "http://api.openai.com/v1",
        "https://api.openai.com:8443/v1",
        "https://api.openai.com/v1/../other",
    ],
)
def test_custom_base_url_rejects_unsafe_scheme_port_and_path(
    base_url: str,
) -> None:
    with pytest.raises(ValidationError, match="AI_BASE_URL"):
        build_settings("openai", ai_base_url=base_url)


@pytest.mark.parametrize(
    ("provider", "provider_type"),
    [
        ("gemini", GeminiProvider),
        ("groq", GroqProvider),
        ("openai", OpenAIProvider),
    ],
)
def test_factory_selects_configured_provider(
    provider: str,
    provider_type: type,
) -> None:
    assert isinstance(create_ai_provider(build_settings(provider)), provider_type)


def test_factory_rejects_disabled_ai_configuration() -> None:
    with pytest.raises(AIProviderConfigurationError, match="AI_PROVIDER"):
        create_ai_provider(Settings(_env_file=None))


@pytest.mark.parametrize(
    ("provider", "expected_host"),
    [
        ("gemini", "generativelanguage.googleapis.com"),
        ("groq", "api.groq.com"),
        ("openai", "api.openai.com"),
    ],
)
def test_factory_provider_is_mockable_and_normalizes_success(
    provider: str,
    expected_host: str,
) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.host == expected_host
        assert "test-provider-key" not in str(request.url)
        assert request.headers.get("authorization", "").endswith(
            "test-provider-key"
        ) or request.headers.get("x-goog-api-key") == "test-provider-key"
        request_payload = json.loads(request.content)
        if provider == "gemini":
            assert request.url.path.endswith(
                "/models/test-model:generateContent"
            )
            assert request_payload["contents"] == [
                {"role": "user", "parts": [{"text": "hello"}]}
            ]
            assert request_payload["systemInstruction"] == {
                "parts": [{"text": "Be concise."}]
            }
            payload = {
                "candidates": [
                    {
                        "content": {"parts": [{"text": "hello"}]},
                        "finishReason": "STOP",
                    }
                ],
                "usageMetadata": {
                    "promptTokenCount": 2,
                    "candidatesTokenCount": 1,
                    "totalTokenCount": 3,
                },
            }
        else:
            assert request.url.path.endswith("/chat/completions")
            assert request_payload["messages"] == [
                {"role": "system", "content": "Be concise."},
                {"role": "user", "content": "hello"},
            ]
            assert request_payload["max_completion_tokens"] == 1024
            payload = {
                "model": "test-model",
                "choices": [
                    {
                        "message": {"content": "hello"},
                        "finish_reason": "stop",
                    }
                ],
                "usage": {
                    "prompt_tokens": 2,
                    "completion_tokens": 1,
                    "total_tokens": 3,
                },
            }
        return httpx.Response(200, json=payload)

    async def generate() -> AIResponse:
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(handler)
        ) as client:
            client_provider = create_ai_provider(
                build_settings(provider),
                http_client=client,
            )
            return await client_provider.generate_response(
                [AIMessage(role="user", content="hello")],
                system_instruction="Be concise.",
            )

    result = asyncio.run(generate())

    assert result.content == "hello"
    assert result.provider == provider
    assert result.model == "test-model"
    assert result.usage is not None
    assert result.usage.total_tokens == 3


@pytest.mark.parametrize("provider", ["gemini", "groq", "openai"])
def test_provider_rejections_are_normalized_without_raw_details(
    provider: str,
) -> None:
    async def request() -> None:
        def handler(_: httpx.Request) -> httpx.Response:
            return httpx.Response(
                400,
                json={"error": "private-provider-error-and-key"},
            )

        async with httpx.AsyncClient(
            transport=httpx.MockTransport(handler)
        ) as client:
            configured_provider = create_ai_provider(
                build_settings(provider),
                http_client=client,
            )
            with pytest.raises(AIProviderRequestError) as error:
                await configured_provider.generate_response(
                    [AIMessage(role="user", content="hello")]
                )
            assert "private-provider-error-and-key" not in str(error.value)

    asyncio.run(request())


@pytest.mark.parametrize("provider", ["gemini", "groq", "openai"])
def test_authentication_errors_are_not_retried(provider: str) -> None:
    attempts = 0

    async def request() -> None:
        def handler(_: httpx.Request) -> httpx.Response:
            nonlocal attempts
            attempts += 1
            return httpx.Response(401, text="sensitive provider response")

        async with httpx.AsyncClient(
            transport=httpx.MockTransport(handler)
        ) as client:
            configured_provider = create_ai_provider(
                build_settings(provider, ai_max_retries=2),
                http_client=client,
            )
            with pytest.raises(AIProviderAuthenticationError):
                await configured_provider.generate_response(
                    [AIMessage(role="user", content="hello")]
                )

    asyncio.run(request())

    assert attempts == 1


def test_transient_provider_error_is_retried_within_configured_limit() -> None:
    attempts = 0

    async def request() -> AIResponse:
        def handler(_: httpx.Request) -> httpx.Response:
            nonlocal attempts
            attempts += 1
            if attempts == 1:
                return httpx.Response(503, text="temporary")
            return httpx.Response(
                200,
                json={
                    "model": "test-model",
                    "choices": [
                        {
                            "message": {"content": "recovered"},
                            "finish_reason": "stop",
                        }
                    ],
                },
            )

        async with httpx.AsyncClient(
            transport=httpx.MockTransport(handler)
        ) as client:
            configured_provider = create_ai_provider(
                build_settings("openai", ai_max_retries=1),
                http_client=client,
            )
            return await configured_provider.generate_response(
                [AIMessage(role="user", content="hello")]
            )

    result = asyncio.run(request())

    assert result.content == "recovered"
    assert attempts == 2
