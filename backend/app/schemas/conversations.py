from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.ai.query.schemas import ColumnReference, QueryCategory, QueryStatus
from app.models.conversation import (
    MAX_CONVERSATION_TITLE_CHARACTERS,
    MAX_IDEMPOTENCY_KEY_CHARACTERS,
)


class ConversationSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ConversationCreateRequest(ConversationSchema):
    dataset_id: UUID
    idempotency_key: str | None = Field(
        default=None,
        min_length=1,
        max_length=MAX_IDEMPOTENCY_KEY_CHARACTERS,
        pattern=r"^[A-Za-z0-9._:-]+$",
    )
    title: str = Field(
        default="New conversation",
        min_length=1,
        max_length=MAX_CONVERSATION_TITLE_CHARACTERS,
    )

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Title must not be blank.")
        return normalized


class ConversationRenameRequest(ConversationSchema):
    title: str = Field(
        min_length=1,
        max_length=MAX_CONVERSATION_TITLE_CHARACTERS,
    )

    @field_validator("title")
    @classmethod
    def normalize_title(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Title must not be blank.")
        return normalized


class ConversationResponse(ConversationSchema):
    id: UUID
    dataset_id: UUID
    title: str = Field(
        min_length=1,
        max_length=MAX_CONVERSATION_TITLE_CHARACTERS,
    )
    created_at: datetime
    updated_at: datetime
    message_count: int = Field(ge=0)


class ConversationListResponse(ConversationSchema):
    items: list[ConversationResponse] = Field(max_length=100)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=100)
    total: int = Field(ge=0)


class ConversationMessageResponse(ConversationSchema):
    id: UUID
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=8000)
    query_category: QueryCategory | None
    query_status: QueryStatus | None
    referenced_columns: list[ColumnReference] = Field(max_length=100)
    limitations: list[str] | None = Field(default=None, max_length=32)
    provider: Literal["gemini", "groq", "openai"] | None
    model: str | None = Field(default=None, max_length=200)
    created_at: datetime


class ConversationDetailResponse(ConversationResponse):
    messages: list[ConversationMessageResponse] = Field(max_length=100)
    message_page: int = Field(ge=1)
    message_page_size: int = Field(ge=1, le=100)
