from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.ai.query.schemas import ColumnReference, QueryCategory, QueryStatus
from app.models.conversation import (
    MAX_IDEMPOTENCY_KEY_CHARACTERS,
    MAX_MESSAGE_LIMITATIONS,
    MAX_REFERENCED_COLUMNS,
)

MAX_CHAT_MESSAGE_CHARACTERS = 4000
MAX_CHAT_ANSWER_CHARACTERS = 8000


class AIChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    dataset_id: UUID
    conversation_id: UUID | None = None
    idempotency_key: str | None = Field(
        default=None,
        min_length=1,
        max_length=MAX_IDEMPOTENCY_KEY_CHARACTERS,
        pattern=r"^[A-Za-z0-9._:-]+$",
    )
    message: str = Field(
        min_length=1,
        max_length=MAX_CHAT_MESSAGE_CHARACTERS,
    )

    @field_validator("message")
    @classmethod
    def reject_blank_message(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message must not be blank.")
        return value


class AIChatResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answer: str = Field(max_length=MAX_CHAT_ANSWER_CHARACTERS)
    dataset_id: UUID
    conversation_id: UUID
    query_category: QueryCategory
    query_status: QueryStatus
    referenced_columns: list[ColumnReference] = Field(
        max_length=MAX_REFERENCED_COLUMNS
    )
    provider: Literal["gemini", "groq", "openai"] | None = None
    model: str | None = Field(
        default=None,
        max_length=200,
        pattern=r"^[A-Za-z0-9][A-Za-z0-9._:/-]*$",
    )
    limitations: list[str] = Field(max_length=MAX_MESSAGE_LIMITATIONS)
