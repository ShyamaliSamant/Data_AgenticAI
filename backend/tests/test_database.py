import asyncio
from unittest.mock import MagicMock, Mock, call

import pytest
from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient
from pymongo import ASCENDING
from pymongo.errors import DuplicateKeyError, ServerSelectionTimeoutError

from app.core import database
from app.core.config import Settings
from app.main import app as api_app
from app.models.user import UserDocument


class UniqueEmailCollectionMock:
    def __init__(self) -> None:
        self.has_unique_email_index = False
        self.documents: list[dict[str, object]] = []

    def create_index(
        self,
        keys: list[tuple[str, int]],
        *,
        unique: bool,
        name: str,
    ) -> str:
        if keys == [("email", ASCENDING)] and unique:
            self.has_unique_email_index = True
        return name

    def insert_one(self, document: dict[str, object]) -> None:
        if self.has_unique_email_index and any(
            stored["email"] == document["email"] for stored in self.documents
        ):
            raise DuplicateKeyError("duplicate normalized email")
        self.documents.append(document)


def test_mongodb_settings_load_from_environment_and_mask_uri(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MONGODB_URI", "mongodb://mock.invalid")
    monkeypatch.setenv("MONGODB_DATABASE", "configured_database")

    configured = Settings(_env_file=None)

    assert configured.mongodb_uri is not None
    assert configured.mongodb_uri.get_secret_value() == "mongodb://mock.invalid"
    assert configured.mongodb_database == "configured_database"
    assert "mock.invalid" not in repr(configured)


def patch_mongodb(
    monkeypatch: pytest.MonkeyPatch,
) -> tuple[MagicMock, MagicMock, MagicMock, Mock]:
    client = MagicMock()
    database_handle = MagicMock()
    users_collection = MagicMock()
    datasets_collection = MagicMock()
    conversations_collection = MagicMock()
    messages_collection = MagicMock()
    collections = {
        database.USERS_COLLECTION: users_collection,
        database.DATASETS_COLLECTION: datasets_collection,
        database.CONVERSATIONS_COLLECTION: conversations_collection,
        database.CONVERSATION_MESSAGES_COLLECTION: messages_collection,
    }
    database_handle.__getitem__.side_effect = collections.__getitem__
    client.__getitem__.return_value = database_handle
    client.admin.command.return_value = {"ok": 1}
    client_factory = Mock(return_value=client)

    monkeypatch.setattr(database, "MongoClient", client_factory)
    monkeypatch.setattr(
        database,
        "settings",
        Settings(
            mongodb_uri="mongodb://mock.invalid",
            mongodb_database="test_database",
        ),
    )
    return client, database_handle, users_collection, client_factory


def test_lifespan_connects_initializes_index_and_closes_client(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, database_handle, users_collection, client_factory = patch_mongodb(monkeypatch)
    app = FastAPI()

    async def run_lifespan() -> None:
        async with database.lifespan(app):
            assert app.state.mongodb_client is client
            assert app.state.mongodb_database is database_handle

    asyncio.run(run_lifespan())

    client_factory.assert_called_once_with("mongodb://mock.invalid")
    client.admin.command.assert_called_once_with("ping")
    users_collection.create_index.assert_called_once_with(
        [("email", ASCENDING)],
        unique=True,
        name="uq_users_email",
    )
    datasets_collection = database_handle[database.DATASETS_COLLECTION]
    datasets_collection.create_index.assert_has_calls(
        [
            call(
                [("dataset_id", ASCENDING)],
                unique=True,
                name="uq_datasets_dataset_id",
            ),
            call(
                [("user_id", ASCENDING), ("dataset_id", ASCENDING)],
                name="ix_datasets_user_id_dataset_id",
            ),
        ]
    )
    conversations_collection = database_handle[database.CONVERSATIONS_COLLECTION]
    assert conversations_collection.create_index.call_args_list == [
        call(
            [
                ("user_id", ASCENDING),
                ("is_deleted", ASCENDING),
                ("updated_at", -1),
                ("_id", -1),
            ],
            name=database.CONVERSATION_HISTORY_INDEX_NAME,
        ),
        call(
            [("user_id", ASCENDING), ("_id", ASCENDING)],
            name=database.CONVERSATION_OWNER_INDEX_NAME,
        ),
        call(
            [("user_id", ASCENDING), ("dataset_id", ASCENDING)],
            name=database.CONVERSATION_DATASET_INDEX_NAME,
        ),
        call(
            [
                ("user_id", ASCENDING),
                ("creation_idempotency_key", ASCENDING),
            ],
            unique=True,
            partialFilterExpression={
                "creation_idempotency_key": {"$type": "string"}
            },
            name=database.CONVERSATION_CREATION_IDEMPOTENCY_INDEX_NAME,
        ),
    ]
    messages_collection = database_handle[
        database.CONVERSATION_MESSAGES_COLLECTION
    ]
    assert messages_collection.create_index.call_args_list == [
        call(
            [
                ("conversation_id", ASCENDING),
                ("user_id", ASCENDING),
                ("created_at", ASCENDING),
                ("_id", ASCENDING),
            ],
            name=database.CONVERSATION_MESSAGE_ORDER_INDEX_NAME,
        ),
        call(
            [
                ("user_id", ASCENDING),
                ("role", ASCENDING),
                ("idempotency_key", ASCENDING),
            ],
            unique=True,
            partialFilterExpression={"idempotency_key": {"$type": "string"}},
            name=database.CONVERSATION_MESSAGE_IDEMPOTENCY_INDEX_NAME,
        ),
    ]
    client.close.assert_called_once()
    assert app.state.mongodb_client is None
    assert app.state.mongodb_database is None


def test_email_index_definition_is_idempotent_and_unique() -> None:
    database_handle = MagicMock()
    users_collection = MagicMock()
    database_handle.__getitem__.return_value = users_collection

    database.ensure_user_indexes(database_handle)
    database.ensure_user_indexes(database_handle)

    expected_call = call(
        [("email", ASCENDING)],
        unique=True,
        name="uq_users_email",
    )
    assert users_collection.create_index.call_args_list == [
        expected_call,
        expected_call,
    ]


def test_dataset_indexes_enforce_unique_ids_and_support_owner_lookup() -> None:
    database_handle = MagicMock()
    datasets_collection = MagicMock()
    database_handle.__getitem__.return_value = datasets_collection

    database.ensure_dataset_indexes(database_handle)

    assert datasets_collection.create_index.call_args_list == [
        call(
            [("dataset_id", ASCENDING)],
            unique=True,
            name="uq_datasets_dataset_id",
        ),
        call(
            [("user_id", ASCENDING), ("dataset_id", ASCENDING)],
            name="ix_datasets_user_id_dataset_id",
        ),
    ]


def test_unique_index_mock_rejects_duplicate_normalized_emails() -> None:
    database_handle = MagicMock()
    users_collection = UniqueEmailCollectionMock()
    database_handle.__getitem__.return_value = users_collection
    first_user = UserDocument(
        name="First User",
        email="Duplicate@example.com",
        hashed_password="first-hash",
    )
    second_user = UserDocument(
        name="Second User",
        email="duplicate@EXAMPLE.COM",
        hashed_password="second-hash",
    )

    database.ensure_user_indexes(database_handle)

    assert first_user.email == second_user.email
    users_collection.insert_one(first_user.to_mongo_document())
    with pytest.raises(DuplicateKeyError):
        users_collection.insert_one(second_user.to_mongo_document())


def test_connection_failure_is_generic_and_closes_client(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    client, _, _, _ = patch_mongodb(monkeypatch)
    client.admin.command.side_effect = ServerSelectionTimeoutError(
        "mock connection failure"
    )
    app = FastAPI()

    async def run_lifespan() -> None:
        async with database.lifespan(app):
            raise AssertionError("Lifespan should not start after a failed ping.")

    with pytest.raises(RuntimeError, match="MongoDB initialization failed"):
        asyncio.run(run_lifespan())

    client.close.assert_called_once()
    assert "mock connection failure" not in caplog.text
    assert app.state.mongodb_database is None


def test_missing_uri_fails_startup_without_creating_client(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client_factory = Mock()
    monkeypatch.setattr(
        database,
        "settings",
        Settings(mongodb_uri=None),
    )
    monkeypatch.setattr(database, "MongoClient", client_factory)
    app = FastAPI()

    async def run_lifespan() -> None:
        async with database.lifespan(app):
            raise AssertionError("Lifespan should require MONGODB_URI.")

    with pytest.raises(RuntimeError, match="MONGODB_URI must be configured"):
        asyncio.run(run_lifespan())

    client_factory.assert_not_called()
    assert app.state.mongodb_client is None
    assert app.state.mongodb_database is None


def test_database_dependency_returns_initialized_database() -> None:
    app = FastAPI()
    expected_database = object()
    app.state.mongodb_database = expected_database
    request = Request({"type": "http", "app": app})

    assert database.get_database(request) is expected_database


def test_database_dependency_returns_safe_unavailable_error() -> None:
    request = Request({"type": "http", "app": FastAPI()})

    with pytest.raises(HTTPException) as error:
        database.get_database(request)

    assert error.value.status_code == 503
    assert error.value.detail == "Database is temporarily unavailable."


def test_health_endpoint_runs_with_mocked_mongodb_lifespan(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, _, _, _ = patch_mongodb(monkeypatch)

    with TestClient(api_app) as test_client:
        response = test_client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "healthy", "service": "backend"}
    client.close.assert_called_once()
