from datetime import datetime, timezone
from uuid import uuid4

import pytest
from bson import BSON
from pydantic import ValidationError

from app.models.conversation import (
    MAX_CONVERSATION_TITLE_CHARACTERS,
    MAX_LIMITATION_CHARACTERS,
    MAX_MESSAGE_CONTENT_CHARACTERS,
    MAX_MESSAGE_LIMITATIONS,
    MAX_REFERENCED_COLUMNS,
    ConversationDocument,
    ConversationMessage,
)


def test_conversation_normalizes_title_and_identifiers() -> None:
    user_id = str(uuid4())
    dataset_id = str(uuid4())
    conversation = ConversationDocument(
        user_id=user_id.upper(),
        dataset_id=dataset_id,
        title="  Sales analysis  ",
    )

    assert conversation.user_id == user_id
    assert conversation.title == "Sales analysis"
    assert conversation.created_at.tzinfo == timezone.utc
    assert conversation.updated_at.tzinfo == timezone.utc
    assert conversation.message_count == 0
    assert conversation.is_deleted is False
    assert conversation.to_mongo_document()["_id"] == conversation.id


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("user_id", "not-a-uuid"),
        ("dataset_id", "not-a-uuid"),
        ("id", "not-a-uuid"),
        ("title", "   "),
        ("title", "x" * (MAX_CONVERSATION_TITLE_CHARACTERS + 1)),
        ("message_count", -1),
    ],
)
def test_conversation_rejects_invalid_fields(field: str, value: object) -> None:
    values: dict[str, object] = {
        "user_id": str(uuid4()),
        "dataset_id": str(uuid4()),
        "title": "Analysis",
    }
    values[field] = value

    with pytest.raises(ValidationError):
        ConversationDocument(**values)


def test_conversation_rejects_updated_at_before_created_at() -> None:
    created_at = datetime(2025, 1, 2, tzinfo=timezone.utc)

    with pytest.raises(ValidationError):
        ConversationDocument(
            user_id=str(uuid4()),
            dataset_id=str(uuid4()),
            title="Analysis",
            created_at=created_at,
            updated_at=datetime(2025, 1, 1, tzinfo=timezone.utc),
        )


def test_conversation_bson_round_trip_accepts_naive_utc_datetimes() -> None:
    conversation = ConversationDocument(
        user_id=str(uuid4()),
        dataset_id=str(uuid4()),
        title="Analysis",
    )

    loaded = ConversationDocument.model_validate(
        BSON(BSON.encode(conversation.to_mongo_document())).decode()
    )

    assert loaded.id == conversation.id
    assert loaded.created_at.tzinfo == timezone.utc
    assert loaded.updated_at.tzinfo == timezone.utc


def test_message_validates_roles_content_and_metadata_bounds() -> None:
    message = ConversationMessage(
        conversation_id=str(uuid4()),
        user_id=str(uuid4()),
        role="assistant",
        content="Summary",
        query_category="dataset_overview",
        referenced_columns=[
            {"name": "revenue", "semantic_type": "numeric"}
        ],
        limitations=["Context is limited."],
    )

    assert message.role == "assistant"
    assert message.referenced_columns[0].name == "revenue"
    assert message.to_mongo_document()["_id"] == message.id

    invalid_values = [
        {"role": "system"},
        {"content": "   "},
        {"content": "x" * (MAX_MESSAGE_CONTENT_CHARACTERS + 1)},
        {"query_category": "arbitrary"},
        {
            "referenced_columns": [
                {"name": "column", "semantic_type": "numeric"}
            ]
            * (MAX_REFERENCED_COLUMNS + 1)
        },
        {"limitations": ["x" * (MAX_LIMITATION_CHARACTERS + 1)]},
        {"limitations": ["limitation"] * (MAX_MESSAGE_LIMITATIONS + 1)},
        {"conversation_id": "not-a-uuid"},
    ]
    base_values: dict[str, object] = {
        "conversation_id": str(uuid4()),
        "user_id": str(uuid4()),
        "role": "user",
        "content": "Question",
    }

    for invalid in invalid_values:
        with pytest.raises(ValidationError):
            ConversationMessage(**(base_values | invalid))


def test_message_content_is_not_in_model_repr() -> None:
    secret_like_content = "private conversation text"
    message = ConversationMessage(
        conversation_id=str(uuid4()),
        user_id=str(uuid4()),
        role="user",
        content=secret_like_content,
    )

    assert secret_like_content not in repr(message)
