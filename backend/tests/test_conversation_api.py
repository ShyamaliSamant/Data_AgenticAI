from collections.abc import Iterator
from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.api.dependencies.auth import get_current_user
from app.core.database import (
    CONVERSATION_MESSAGES_COLLECTION,
    CONVERSATIONS_COLLECTION,
    DATASETS_COLLECTION,
    get_database,
)
from app.main import app
from app.models.user import UserPublic

USER_A_ID = "00000000-0000-4000-8000-000000000001"
USER_B_ID = "00000000-0000-4000-8000-000000000002"
DATASET_A_ID = "00000000-0000-4000-8000-000000000101"
DATASET_B_ID = "00000000-0000-4000-8000-000000000102"
DATASET_C_ID = "00000000-0000-4000-8000-000000000103"


class Cursor:
    def __init__(self, documents: list[dict[str, Any]]) -> None:
        self.documents = documents

    def sort(self, fields: list[tuple[str, int]]) -> "Cursor":
        for field, direction in reversed(fields):
            self.documents.sort(
                key=lambda item: item[field],
                reverse=direction < 0,
            )
        return self

    def skip(self, count: int) -> "Cursor":
        self.documents = self.documents[count:]
        return self

    def limit(self, count: int) -> "Cursor":
        self.documents = self.documents[:count]
        return self

    def __iter__(self) -> Iterator[dict[str, Any]]:
        return iter(self.documents)


class Collection:
    def __init__(self, documents: list[dict[str, Any]] | None = None) -> None:
        self.documents = documents or []

    def find_one(self, query: dict[str, object]) -> dict[str, Any] | None:
        for document in self.documents:
            if all(document.get(key) == value for key, value in query.items()):
                return dict(document)
        return None

    def insert_one(self, document: dict[str, Any]) -> SimpleNamespace:
        self.documents.append(dict(document))
        return SimpleNamespace(inserted_id=document.get("_id"))

    def find(self, query: dict[str, object]) -> Cursor:
        return Cursor(
            [
                dict(document)
                for document in self.documents
                if all(
                    document.get(key) == value
                    for key, value in query.items()
                )
            ]
        )

    def count_documents(self, query: dict[str, object]) -> int:
        return sum(
            1
            for document in self.documents
            if all(document.get(key) == value for key, value in query.items())
        )

    def update_one(
        self,
        query: dict[str, object],
        update: dict[str, dict[str, object]],
    ) -> SimpleNamespace:
        for document in self.documents:
            if not all(
                document.get(key) == value for key, value in query.items()
            ):
                continue
            for field, value in update.get("$set", {}).items():
                document[field] = value
            for field, value in update.get("$inc", {}).items():
                document[field] = int(document.get(field, 0)) + int(value)
            for field, value in update.get("$max", {}).items():
                if field not in document or document[field] < value:
                    document[field] = value
            return SimpleNamespace(matched_count=1, modified_count=1)
        return SimpleNamespace(matched_count=0, modified_count=0)

    def find_one_and_update(
        self,
        query: dict[str, object],
        update: dict[str, dict[str, object]],
        **_: object,
    ) -> dict[str, Any] | None:
        result = self.update_one(query, update)
        if result.matched_count == 0:
            return None
        return self.find_one(query)


class Database:
    def __init__(self) -> None:
        self.collections = {
            DATASETS_COLLECTION: Collection(
                [
                    {"dataset_id": DATASET_A_ID, "user_id": USER_A_ID},
                    {"dataset_id": DATASET_B_ID, "user_id": USER_B_ID},
                    {"dataset_id": DATASET_C_ID, "user_id": USER_A_ID},
                ]
            ),
            CONVERSATIONS_COLLECTION: Collection(),
            CONVERSATION_MESSAGES_COLLECTION: Collection(),
        }

    def __getitem__(self, key: str) -> Collection:
        return self.collections[key]


class APIState:
    def __init__(self) -> None:
        self.database = Database()
        self.user_id = USER_A_ID
        now = datetime.now(timezone.utc)
        self.users = {
            user_id: UserPublic(
                id=user_id,
                name="Conversation User",
                email=f"{user_id[-1]}@example.com",
                created_at=now,
                updated_at=now,
                is_active=True,
            )
            for user_id in (USER_A_ID, USER_B_ID)
        }

    def current_user(self) -> UserPublic:
        return self.users[self.user_id]


@pytest.fixture
def conversation_api() -> Iterator[tuple[TestClient, APIState]]:
    previous_overrides = app.dependency_overrides.copy()
    state = APIState()
    app.dependency_overrides[get_database] = lambda: state.database
    app.dependency_overrides[get_current_user] = state.current_user
    client = TestClient(app, raise_server_exceptions=False)
    try:
        yield client, state
    finally:
        client.close()
        app.dependency_overrides.clear()
        app.dependency_overrides.update(previous_overrides)


def create_conversation(
    client: TestClient,
    dataset_id: str = DATASET_A_ID,
) -> dict[str, Any]:
    response = client.post(
        "/api/conversations",
        json={"dataset_id": dataset_id},
    )
    assert response.status_code == 201
    return response.json()


def test_conversation_routes_require_authentication(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, _ = conversation_api
    app.dependency_overrides.pop(get_current_user)

    response = client.get("/api/conversations")

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_create_conversation_checks_dataset_ownership_and_hides_internal_fields(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, state = conversation_api

    created = create_conversation(client)
    response = client.post(
        "/api/conversations",
        json={"dataset_id": DATASET_B_ID, "user_id": USER_B_ID},
    )

    assert set(created) == {
        "id",
        "dataset_id",
        "title",
        "created_at",
        "updated_at",
        "message_count",
    }
    assert created["dataset_id"] == DATASET_A_ID
    assert "user_id" not in created
    assert "is_deleted" not in created
    assert response.status_code == 422
    assert response.json() == {"detail": "Invalid conversation request."}
    assert state.database[CONVERSATIONS_COLLECTION].count_documents(
        {"user_id": USER_A_ID, "is_deleted": False}
    ) == 1


def test_create_conversation_rejects_another_users_dataset(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, state = conversation_api

    response = client.post(
        "/api/conversations",
        json={"dataset_id": DATASET_B_ID},
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "Conversation was not found."}
    assert state.database[CONVERSATIONS_COLLECTION].documents == []


def test_create_conversation_supports_idempotent_retries(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, state = conversation_api

    first = client.post(
        "/api/conversations",
        json={"dataset_id": DATASET_A_ID, "idempotency_key": "create-001"},
    )
    retry = client.post(
        "/api/conversations",
        json={"dataset_id": DATASET_A_ID, "idempotency_key": "create-001"},
    )

    assert first.status_code == retry.status_code == 201
    assert first.json()["id"] == retry.json()["id"]
    assert len(state.database[CONVERSATIONS_COLLECTION].documents) == 1


def test_list_conversations_is_paginated_and_dataset_filtered(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, state = conversation_api
    first = create_conversation(client)
    second = create_conversation(client)
    third = create_conversation(client, DATASET_C_ID)

    state.database[CONVERSATIONS_COLLECTION].documents.append(
        {
            "_id": str(uuid4()),
            "user_id": USER_B_ID,
            "dataset_id": DATASET_B_ID,
            "title": "Other user's conversation",
            "created_at": datetime.now(timezone.utc),
            "updated_at": datetime.now(timezone.utc),
            "message_count": 0,
            "is_deleted": False,
        }
    )
    state.database[CONVERSATIONS_COLLECTION].documents[0]["is_deleted"] = True

    response = client.get(
        "/api/conversations",
        params={"page": 1, "page_size": 1, "dataset_id": DATASET_A_ID},
    )

    assert response.status_code == 200
    assert response.json()["page"] == 1
    assert response.json()["page_size"] == 1
    assert response.json()["total"] == 1
    assert response.json()["items"][0]["id"] in {first["id"], second["id"]}

    first_page = client.get(
        "/api/conversations",
        params={"page": 1, "page_size": 1},
    ).json()
    second_page = client.get(
        "/api/conversations",
        params={"page": 2, "page_size": 1},
    ).json()
    assert first_page["total"] == 2
    assert second_page["total"] == 2
    assert first_page["items"][0]["id"] != second_page["items"][0]["id"]
    assert third["dataset_id"] == DATASET_C_ID


def test_list_rejects_page_beyond_repository_offset_limit(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, _ = conversation_api

    response = client.get(
        "/api/conversations",
        params={"page": 10002, "page_size": 1},
    )

    assert response.status_code == 422
    assert response.json() == {"detail": "Invalid pagination parameters."}


def test_get_conversation_returns_bounded_chronological_messages(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, state = conversation_api
    conversation = create_conversation(client)
    conversation_id = conversation["id"]
    messages = state.database[CONVERSATION_MESSAGES_COLLECTION]
    timestamp = datetime.now(timezone.utc)
    messages.documents.extend(
        [
            {
                "_id": str(uuid4()),
                "conversation_id": conversation_id,
                "user_id": USER_A_ID,
                "role": "assistant",
                "content": "Answer",
                "query_category": "dataset_overview",
                "query_status": "classified",
                "referenced_columns": [],
                "limitations": [],
                "provider": "groq",
                "model": "safe-model",
                "created_at": timestamp.replace(microsecond=2),
            },
            {
                "_id": str(uuid4()),
                "conversation_id": conversation_id,
                "user_id": USER_A_ID,
                "role": "user",
                "content": "Question",
                "query_category": "dataset_overview",
                "query_status": "classified",
                "referenced_columns": [],
                "created_at": timestamp.replace(microsecond=1),
            },
            {
                "_id": str(uuid4()),
                "conversation_id": conversation_id,
                "user_id": USER_B_ID,
                "role": "user",
                "content": "Should not be visible",
                "created_at": timestamp,
            },
        ]
    )

    response = client.get(
        f"/api/conversations/{conversation_id}",
        params={"page_size": 1},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["message_page"] == 1
    assert body["message_page_size"] == 1
    assert [item["content"] for item in body["messages"]] == ["Question"]
    assert "user_id" not in body
    assert "conversation_id" not in body["messages"][0]
    assert "idempotency_key" not in body["messages"][0]


def test_get_conversation_rejects_invalid_and_cross_user_ids(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, state = conversation_api
    conversation = create_conversation(client)
    state.user_id = USER_B_ID

    missing = client.get(f"/api/conversations/{conversation['id']}")
    malformed = client.get("/api/conversations/not-a-uuid")

    assert missing.status_code == malformed.status_code == 404
    assert missing.json() == malformed.json() == {
        "detail": "Conversation was not found."
    }


def test_rename_updates_title_and_timestamp(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, _ = conversation_api
    conversation = create_conversation(client)

    response = client.patch(
        f"/api/conversations/{conversation['id']}",
        json={"title": "  A new name  "},
    )

    assert response.status_code == 200
    assert response.json()["title"] == "A new name"
    assert response.json()["updated_at"] >= conversation["updated_at"]
    assert "user_id" not in response.json()


def test_rename_rejects_blank_and_overlong_titles_safely(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, _ = conversation_api
    conversation = create_conversation(client)

    blank = client.patch(
        f"/api/conversations/{conversation['id']}",
        json={"title": "   "},
    )
    too_long = client.patch(
        f"/api/conversations/{conversation['id']}",
        json={"title": "x" * 121},
    )

    assert blank.status_code == too_long.status_code == 422
    assert too_long.text == '{"detail":"Invalid conversation request."}'
    assert "x" * 121 not in too_long.text


def test_soft_delete_hides_conversation_and_messages_from_normal_routes(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, state = conversation_api
    conversation = create_conversation(client)
    conversation_id = conversation["id"]
    state.database[CONVERSATION_MESSAGES_COLLECTION].documents.append(
        {
            "_id": str(uuid4()),
            "conversation_id": conversation_id,
            "user_id": USER_A_ID,
            "role": "user",
            "content": "private",
            "created_at": datetime.now(timezone.utc),
        }
    )

    deleted = client.delete(f"/api/conversations/{conversation_id}")
    detail = client.get(f"/api/conversations/{conversation_id}")
    listing = client.get("/api/conversations")

    assert deleted.status_code == 204
    assert detail.status_code == 404
    assert listing.json()["items"] == []
    assert state.database[CONVERSATION_MESSAGES_COLLECTION].documents


def test_deleted_conversation_cannot_be_renamed_or_deleted_again(
    conversation_api: tuple[TestClient, APIState],
) -> None:
    client, _ = conversation_api
    conversation = create_conversation(client)
    conversation_id = conversation["id"]
    assert client.delete(f"/api/conversations/{conversation_id}").status_code == 204

    rename = client.patch(
        f"/api/conversations/{conversation_id}",
        json={"title": "Updated"},
    )
    delete_again = client.delete(f"/api/conversations/{conversation_id}")

    assert rename.status_code == delete_again.status_code == 404
