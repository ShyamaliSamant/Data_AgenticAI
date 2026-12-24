from datetime import datetime, timezone
from typing import Literal
from uuid import UUID, uuid4

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

from app.ai.query.schemas import ColumnReference, QueryCategory, QueryStatus

MAX_CONVERSATION_TITLE_CHARACTERS = 120
MAX_MESSAGE_CONTENT_CHARACTERS = 8000
MAX_REFERENCED_COLUMNS = 100
MAX_MESSAGE_LIMITATIONS = 32
MAX_LIMITATION_CHARACTERS = 300
MAX_IDEMPOTENCY_KEY_CHARACTERS = 128


def normalize_uuid_identifier(value: object) -> object:
    if not isinstance(value, str):
        return value
    try:
        normalized = str(UUID(value))
    except (AttributeError, TypeError, ValueError):
        raise ValueError("Identifier must be a UUID.") from None
    if normalized != value.lower():
        raise ValueError("Identifier must be a UUID.")
    return normalized


def normalize_conversation_title(value: object) -> object:
    if not isinstance(value, str):
        return value
    normalized = value.strip()
    if not normalized:
        raise ValueError("Conversation title must not be blank.")
    if len(normalized) > MAX_CONVERSATION_TITLE_CHARACTERS:
        raise ValueError("Conversation title exceeds the configured limit.")
    return normalized


def normalize_utc_datetime(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    if value.utcoffset() is None:
        raise ValueError("Timestamps must include a timezone.")
    return value.astimezone(timezone.utc)


class ConversationDocument(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()), alias="_id")
    user_id: str
    dataset_id: str
    title: str = Field(
        min_length=1,
        max_length=MAX_CONVERSATION_TITLE_CHARACTERS,
    )
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    message_count: int = Field(default=0, ge=0)
    is_deleted: bool = False
    creation_idempotency_key: str | None = Field(
        default=None,
        min_length=1,
        max_length=MAX_IDEMPOTENCY_KEY_CHARACTERS,
        pattern=r"^[A-Za-z0-9._:-]+$",
        repr=False,
    )

    model_config = ConfigDict(populate_by_name=True, extra="forbid")

    @field_validator("id", "user_id", "dataset_id", mode="before")
    @classmethod
    def validate_uuid_identifiers(cls, value: object) -> object:
        return normalize_uuid_identifier(value)

    @field_validator("title", mode="before")
    @classmethod
    def normalize_title(cls, value: object) -> object:
        return normalize_conversation_title(value)

    @field_validator("created_at", "updated_at")
    @classmethod
    def require_utc_timestamp(cls, value: datetime) -> datetime:
        return normalize_utc_datetime(value)

    @model_validator(mode="after")
    def validate_timestamp_order(self) -> "ConversationDocument":
        if self.updated_at < self.created_at:
            raise ValueError("updated_at must not precede created_at.")
        return self

    def to_mongo_document(self) -> dict[str, object]:
        return self.model_dump(mode="python", by_alias=True)


class ConversationMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()), alias="_id")
    conversation_id: str
    user_id: str
    role: Literal["user", "assistant"]
    content: str = Field(
        min_length=1,
        max_length=MAX_MESSAGE_CONTENT_CHARACTERS,
        repr=False,
    )
    query_category: QueryCategory | None = None
    query_status: QueryStatus | None = None
    referenced_columns: list[ColumnReference] = Field(
        default_factory=list,
        max_length=MAX_REFERENCED_COLUMNS,
    )
    limitations: list[str] | None = Field(
        default=None,
        max_length=MAX_MESSAGE_LIMITATIONS,
    )
    provider: Literal["gemini", "groq", "openai"] | None = None
    model: str | None = Field(
        default=None,
        max_length=200,
        pattern=r"^[A-Za-z0-9][A-Za-z0-9._:/-]*$",
    )
    idempotency_key: str | None = Field(
        default=None,
        min_length=1,
        max_length=MAX_IDEMPOTENCY_KEY_CHARACTERS,
        pattern=r"^[A-Za-z0-9._:-]+$",
        repr=False,
    )
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    model_config = ConfigDict(populate_by_name=True, extra="forbid")

    @field_validator("id", "conversation_id", "user_id", mode="before")
    @classmethod
    def validate_uuid_identifiers(cls, value: object) -> object:
        return normalize_uuid_identifier(value)

    @field_validator("content")
    @classmethod
    def reject_blank_content(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message content must not be blank.")
        return value

    @field_validator("limitations")
    @classmethod
    def bound_limitation_text(
        cls,
        value: list[str] | None,
    ) -> list[str] | None:
        if value is not None and any(
            len(limitation) > MAX_LIMITATION_CHARACTERS
            for limitation in value
        ):
            raise ValueError("Limitation text exceeds the configured limit.")
        return value

    @field_validator("created_at")
    @classmethod
    def require_utc_timestamp(cls, value: datetime) -> datetime:
        return normalize_utc_datetime(value)

    def to_mongo_document(self) -> dict[str, object]:
        return self.model_dump(mode="python", by_alias=True)
