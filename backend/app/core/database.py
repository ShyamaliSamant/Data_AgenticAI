import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.core.config import settings

logger = logging.getLogger(__name__)

USERS_COLLECTION = "users"
USER_EMAIL_INDEX_NAME = "uq_users_email"
DATASETS_COLLECTION = "datasets"
DATASET_ID_INDEX_NAME = "uq_datasets_dataset_id"
DATASET_OWNER_INDEX_NAME = "ix_datasets_user_id_dataset_id"
CONVERSATIONS_COLLECTION = "conversations"
CONVERSATION_MESSAGES_COLLECTION = "conversation_messages"
CONVERSATION_HISTORY_INDEX_NAME = "ix_conversations_user_deleted_updated"
CONVERSATION_OWNER_INDEX_NAME = "ix_conversations_user_id_id"
CONVERSATION_DATASET_INDEX_NAME = "ix_conversations_user_id_dataset_id"
CONVERSATION_CREATION_IDEMPOTENCY_INDEX_NAME = (
    "uq_conversations_user_creation_key"
)
CONVERSATION_MESSAGE_ORDER_INDEX_NAME = "ix_messages_conversation_user_created_id"
CONVERSATION_MESSAGE_IDEMPOTENCY_INDEX_NAME = (
    "uq_messages_user_role_idempotency"
)


def ensure_user_indexes(database: Database) -> None:
    database[USERS_COLLECTION].create_index(
        [("email", ASCENDING)],
        unique=True,
        name=USER_EMAIL_INDEX_NAME,
    )


def ensure_dataset_indexes(database: Database) -> None:
    datasets = database[DATASETS_COLLECTION]
    datasets.create_index(
        [("dataset_id", ASCENDING)],
        unique=True,
        name=DATASET_ID_INDEX_NAME,
    )
    datasets.create_index(
        [("user_id", ASCENDING), ("dataset_id", ASCENDING)],
        name=DATASET_OWNER_INDEX_NAME,
    )


def ensure_conversation_indexes(database: Database) -> None:
    conversations = database[CONVERSATIONS_COLLECTION]
    messages = database[CONVERSATION_MESSAGES_COLLECTION]

    # MongoDB creates a unique _id index automatically for conversation IDs.
    conversations.create_index(
        [
            ("user_id", ASCENDING),
            ("is_deleted", ASCENDING),
            ("updated_at", DESCENDING),
            ("_id", DESCENDING),
        ],
        name=CONVERSATION_HISTORY_INDEX_NAME,
    )
    conversations.create_index(
        [("user_id", ASCENDING), ("_id", ASCENDING)],
        name=CONVERSATION_OWNER_INDEX_NAME,
    )
    conversations.create_index(
        [("user_id", ASCENDING), ("dataset_id", ASCENDING)],
        name=CONVERSATION_DATASET_INDEX_NAME,
    )
    conversations.create_index(
        [
            ("user_id", ASCENDING),
            ("creation_idempotency_key", ASCENDING),
        ],
        unique=True,
        partialFilterExpression={
            "creation_idempotency_key": {"$type": "string"}
        },
        name=CONVERSATION_CREATION_IDEMPOTENCY_INDEX_NAME,
    )
    messages.create_index(
        [
            ("conversation_id", ASCENDING),
            ("user_id", ASCENDING),
            ("created_at", ASCENDING),
            ("_id", ASCENDING),
        ],
        name=CONVERSATION_MESSAGE_ORDER_INDEX_NAME,
    )
    messages.create_index(
        [
            ("user_id", ASCENDING),
            ("role", ASCENDING),
            ("idempotency_key", ASCENDING),
        ],
        unique=True,
        partialFilterExpression={"idempotency_key": {"$type": "string"}},
        name=CONVERSATION_MESSAGE_IDEMPOTENCY_INDEX_NAME,
    )


def _initialize_database(client: MongoClient, database_name: str) -> Database:
    client.admin.command("ping")
    database = client[database_name]
    ensure_user_indexes(database)
    ensure_dataset_indexes(database)
    ensure_conversation_indexes(database)
    return database


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.mongodb_client = None
    app.state.mongodb_database = None

    if settings.mongodb_uri is None:
        raise RuntimeError("MONGODB_URI must be configured before starting the API.")

    client: MongoClient | None = None
    try:
        try:
            client = MongoClient(settings.mongodb_uri.get_secret_value())
            database = await asyncio.to_thread(
                _initialize_database,
                client,
                settings.mongodb_database,
            )
        except PyMongoError:
            logger.error(
                "MongoDB initialization failed; verify configuration and database availability."
            )
            raise RuntimeError("MongoDB initialization failed.") from None

        app.state.mongodb_client = client
        app.state.mongodb_database = database
        yield
    finally:
        if client is not None:
            client.close()
        app.state.mongodb_client = None
        app.state.mongodb_database = None


def get_database(request: Request) -> Database:
    database = getattr(request.app.state, "mongodb_database", None)
    if database is None:
        raise HTTPException(
            status_code=503,
            detail="Database is temporarily unavailable.",
        )
    return database
