import httpx

from app.ai.base import (
    AIProvider,
    AIProviderConfigurationError,
    HTTPAIProvider,
)
from app.ai.providers import GeminiProvider, GroqProvider, OpenAIProvider
from app.core.config import Settings, settings

PROVIDER_TYPES: dict[str, type[HTTPAIProvider]] = {
    "gemini": GeminiProvider,
    "groq": GroqProvider,
    "openai": OpenAIProvider,
}


def create_ai_provider(
    config: Settings | None = None,
    *,
    http_client: httpx.AsyncClient | None = None,
) -> AIProvider:
    selected_config = config or settings
    provider_name = selected_config.ai_provider
    if provider_name is None:
        raise AIProviderConfigurationError("AI_PROVIDER is not configured.")

    provider_type = PROVIDER_TYPES.get(provider_name)
    if provider_type is None:
        raise AIProviderConfigurationError("AI_PROVIDER is not supported.")
    if selected_config.ai_api_key is None:
        raise AIProviderConfigurationError(
            "AI_API_KEY is required when AI_PROVIDER is configured."
        )
    if selected_config.ai_model is None:
        raise AIProviderConfigurationError(
            "AI_MODEL is required when AI_PROVIDER is configured."
        )

    return provider_type(selected_config, http_client=http_client)
