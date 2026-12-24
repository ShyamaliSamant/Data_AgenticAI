from typing import Literal
from urllib.parse import unquote, urlsplit

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

JWT_ALLOWED_ALGORITHMS = frozenset({"HS256"})
AI_PROVIDER_HOSTS = {
    "gemini": "generativelanguage.googleapis.com",
    "groq": "api.groq.com",
    "openai": "api.openai.com",
}


class Settings(BaseSettings):
    frontend_origin: str = "http://localhost:3000"
    mongodb_uri: SecretStr | None = None
    mongodb_database: str = "ai_data_analyst"
    jwt_secret: SecretStr | None = None
    jwt_algorithm: str = "HS256"
    jwt_access_token_expiry_minutes: int = Field(default=15, gt=0)
    ai_provider: Literal["gemini", "groq", "openai"] | None = None
    ai_api_key: SecretStr | None = None
    ai_model: str | None = Field(default=None, min_length=1, max_length=200)
    ai_base_url: str | None = None
    ai_timeout_seconds: float = Field(default=30.0, gt=0, le=120)
    ai_max_retries: int = Field(default=2, ge=0, le=5)
    ai_context_max_sample_rows: int = Field(default=5, ge=0, le=20)
    ai_context_max_columns: int = Field(default=50, ge=1, le=100)
    ai_context_max_cell_characters: int = Field(default=200, ge=8, le=1000)
    ai_context_max_column_name_characters: int = Field(default=128, ge=8, le=256)
    ai_context_max_characters: int = Field(default=12_000, ge=256, le=50_000)
    ai_context_max_tokens: int = Field(default=3_000, ge=64, le=12_500)
    ai_context_max_insights: int = Field(default=20, ge=0, le=100)
    ai_context_max_correlations: int = Field(default=20, ge=0, le=100)

    @field_validator("ai_api_key", mode="before")
    @classmethod
    def normalize_ai_api_key(cls, value: object) -> object:
        if isinstance(value, str):
            normalized = value.strip()
            return SecretStr(normalized) if normalized else None
        return value

    @field_validator("ai_model", "ai_base_url", mode="before")
    @classmethod
    def normalize_optional_ai_strings(cls, value: object) -> object:
        if isinstance(value, str):
            normalized = value.strip()
            return normalized or None
        return value

    @field_validator("mongodb_database")
    @classmethod
    def validate_mongodb_database(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("MONGODB_DATABASE must not be empty.")
        return normalized

    @field_validator("jwt_algorithm")
    @classmethod
    def validate_jwt_algorithm(cls, value: str) -> str:
        if value not in JWT_ALLOWED_ALGORITHMS:
            raise ValueError("JWT_ALGORITHM is not supported.")
        return value

    @model_validator(mode="after")
    def validate_ai_configuration(self) -> "Settings":
        if self.ai_provider is None:
            if self.ai_base_url is not None:
                raise ValueError("AI_BASE_URL requires AI_PROVIDER to be configured.")
            return self

        if self.ai_api_key is None:
            raise ValueError("AI_API_KEY is required when AI_PROVIDER is configured.")
        if self.ai_model is None:
            raise ValueError("AI_MODEL is required when AI_PROVIDER is configured.")

        if self.ai_base_url is not None:
            try:
                parsed_url = urlsplit(self.ai_base_url)
                host = parsed_url.hostname
                port = parsed_url.port
            except ValueError:
                raise ValueError(
                    "AI_BASE_URL must use the configured provider's HTTPS host."
                ) from None

            expected_host = AI_PROVIDER_HOSTS[self.ai_provider]
            safe_path = all(
                segment not in {".", ".."}
                for segment in unquote(parsed_url.path).split("/")
            )
            if (
                parsed_url.scheme != "https"
                or host is None
                or host.lower() != expected_host
                or port not in {None, 443}
                or parsed_url.username is not None
                or parsed_url.password is not None
                or parsed_url.query
                or parsed_url.fragment
                or not safe_path
            ):
                raise ValueError(
                    "AI_BASE_URL must use the configured provider's HTTPS host."
                )

        return self

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
