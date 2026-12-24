from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from threading import Barrier, Lock
from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from pydantic import ValidationError
from pymongo.errors import DuplicateKeyError, ServerSelectionTimeoutError
from types import SimpleNamespace

from app.core.database import (
    CONVERSATION_MESSAGES_COLLECTION,
    CONVERSATIONS_COLLECTION,
    DATASETS_COLLECTION,
)
from app.models.conversation import ConversationDocument, ConversationMessage
from app.models.user import UserPublic
from app.repositories.conversation_repository import (
    MAX_PAGE_OFFSET,
    MAX_PAGE_SIZE,
    ConversationConsistencyError,
    ConversationNotFoundError,
    ConversationRepository,
    IdempotencyConflictError,
    InvalidConversationIdentifierError,
)


@pytest.fixture
def repository_components() -> tuple[
    ConversationRepository,
    MagicMock,
    MagicMock,
    MagicMock,
    UserPublic,
]:
    conversations = MagicMock()
    messages = MagicMock()
    datasets = MagicMock()
    database = MagicMock()
    database.__getitem__.side_effect = {
        CONVERSATIONS_COLLECTION: conversations,
        CONVERSATION_MESSAGES_COLLECTION: messages,
        DATASETS_COLLECTION: datasets,
    }.__getitem__
    now = datetime.now(timezone.utc)
    user = UserPublic(
        id=str(uuid4()),
        name="Test User",
        email="test@example.com",
        created_at=now,
        updated_at=now,
        is_active=True,
    )
    return (
        ConversationRepository(database),
        conversations,
        messages,
        datasets,
        user,
    )


def test_create_conversation_checks_dataset_ownership_and_inserts(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, _, datasets, user = repository_components
    dataset_id = str(uuid4())
    datasets.find_one.return_value = {"dataset_id": dataset_id}

    conversation = repository.create_conversation(
        user,
        dataset_id,
        "  Monthly report  ",
    )

    datasets.find_one.assert_called_once_with(
        {"dataset_id": dataset_id, "user_id": user.id}
    )
    conversations.insert_one.assert_called_once_with(
        conversation.to_mongo_document()
    )
    assert conversation.title == "Monthly report"
    assert conversation.user_id == user.id
    assert conversation.dataset_id == dataset_id


def test_create_conversation_rejects_unowned_dataset(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, _, datasets, user = repository_components
    datasets.find_one.return_value = None

    with pytest.raises(ConversationNotFoundError):
        repository.create_conversation(user, str(uuid4()))

    conversations.insert_one.assert_not_called()


def test_create_conversation_reuses_creation_idempotency_key(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, _, datasets, user = repository_components
    dataset_id = str(uuid4())
    datasets.find_one.return_value = {"dataset_id": dataset_id}
    conversations.find_one.return_value = None

    created = repository.create_conversation(
        user,
        dataset_id,
        "Question",
        idempotency_key="turn-1",
    )
    conversations.find_one.return_value = created.to_mongo_document()

    retried = repository.create_conversation(
        user,
        dataset_id,
        "Question",
        idempotency_key="turn-1",
    )

    assert retried.id == created.id
    assert conversations.insert_one.call_count == 1


def test_creation_key_cannot_be_reused_for_another_dataset_or_title(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, _, datasets, user = repository_components
    dataset_id = str(uuid4())
    other_dataset_id = str(uuid4())
    datasets.find_one.side_effect = lambda query: {
        "dataset_id": query["dataset_id"],
        "user_id": user.id,
    }
    conversations.find_one.return_value = None

    created = repository.create_conversation(
        user,
        dataset_id,
        "Question",
        idempotency_key="turn-global",
    )
    conversations.find_one.return_value = created.to_mongo_document()

    with pytest.raises(IdempotencyConflictError):
        repository.create_conversation(
            user,
            other_dataset_id,
            "Question",
            idempotency_key="turn-global",
        )
    with pytest.raises(IdempotencyConflictError):
        repository.create_conversation(
            user,
            dataset_id,
            "Different title",
            idempotency_key="turn-global",
        )

    assert conversations.insert_one.call_count == 1


def test_conversation_creation_recovers_duplicate_key_race(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, _, datasets, user = repository_components
    dataset_id = str(uuid4())
    datasets.find_one.return_value = {"dataset_id": dataset_id}
    existing = ConversationDocument(
        user_id=user.id,
        dataset_id=dataset_id,
        title="Question",
        creation_idempotency_key="turn-race",
    )
    conversations.find_one.side_effect = [
        None,
        existing.to_mongo_document(),
    ]
    conversations.insert_one.side_effect = DuplicateKeyError("duplicate key")

    conversation = repository.create_conversation(
        user,
        dataset_id,
        "Question",
        idempotency_key="turn-race",
    )

    assert conversation.id == existing.id

def test_get_conversation_scopes_lookup_to_authenticated_user(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, _, _, user = repository_components
    conversation_id = str(uuid4())
    other_user_id = str(uuid4())
    conversations.find_one.return_value = None

    with pytest.raises(ConversationNotFoundError):
        repository.get_conversation_for_user(user, conversation_id)

    conversations.find_one.assert_called_once_with(
        {
            "_id": conversation_id,
            "user_id": user.id,
            "is_deleted": False,
        }
    )
    assert other_user_id != user.id


@pytest.mark.parametrize(
    ("limit", "offset"),
    [
        (0, 0),
        (MAX_PAGE_SIZE + 1, 0),
        (True, 0),
        (1, -1),
        (1, MAX_PAGE_OFFSET + 1),
    ],
)
def test_list_conversations_rejects_out_of_range_pagination(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
    limit: int,
    offset: int,
) -> None:
    repository, conversations, _, _, user = repository_components

    with pytest.raises(ValueError):
        repository.list_conversations_for_user(
            user,
            limit=limit,
            offset=offset,
        )

    conversations.find.assert_not_called()


def test_list_conversations_excludes_deleted_and_scopes_dataset(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, _, _, user = repository_components
    dataset_id = str(uuid4())
    cursor = MagicMock()
    cursor.sort.return_value = cursor
    cursor.skip.return_value = cursor
    cursor.limit.return_value = cursor
    cursor.__iter__.return_value = iter([])
    conversations.find.return_value = cursor

    assert repository.list_conversations_for_user(
        user,
        dataset_id=dataset_id,
        limit=10,
        offset=5,
    ) == []

    conversations.find.assert_called_once_with(
        {
            "user_id": user.id,
            "is_deleted": False,
            "dataset_id": dataset_id,
        }
    )
    cursor.sort.assert_called_once_with(
        [("updated_at", -1), ("_id", -1)]
    )
    cursor.skip.assert_called_once_with(5)
    cursor.limit.assert_called_once_with(10)


def test_update_title_enforces_bound_before_database_write(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, _, _, user = repository_components

    with pytest.raises(ValueError):
        repository.update_conversation_title(
            user,
            str(uuid4()),
            "x" * 121,
        )

    conversations.find_one_and_update.assert_not_called()


def test_insert_message_updates_count_and_timestamp(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, messages, _, user = repository_components
    conversation_id = str(uuid4())
    stored_conversation = ConversationDocument(
        id=conversation_id,
        user_id=user.id,
        dataset_id=str(uuid4()),
        title="History",
    )
    conversations.find_one.return_value = stored_conversation.to_mongo_document()
    conversations.update_one.return_value.matched_count = 1
    messages.count_documents.return_value = 0

    message = repository.insert_message(
        user,
        conversation_id,
        role="assistant",
        content="There are 12 rows.",
        query_category="dataset_overview",
        referenced_columns=[
            {"name": "revenue", "semantic_type": "numeric"}
        ],
        limitations=["Only supplied context was used."],
    )
    messages.insert_one.assert_called_once_with(message.to_mongo_document())
    conversations.update_one.assert_called_once_with(
        {
            "_id": conversation_id,
            "user_id": user.id,
            "is_deleted": False,
        },
        {
            "$inc": {"message_count": 1},
            "$max": {"updated_at": message.created_at},
        },
    )


def test_insert_message_reuses_idempotency_key_without_incrementing_count(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, messages, _, user = repository_components
    conversation_id = str(uuid4())
    conversation = ConversationDocument(
        id=conversation_id,
        user_id=user.id,
        dataset_id=str(uuid4()),
        title="History",
        message_count=1,
    )
    existing = ConversationMessage(
        conversation_id=conversation_id,
        user_id=user.id,
        role="user",
        content="Question",
        idempotency_key="turn-1",
    )
    conversations.find_one.return_value = conversation.to_mongo_document()
    messages.find_one.return_value = existing.to_mongo_document()
    messages.count_documents.return_value = 1

    retried = repository.insert_message(
        user,
        conversation_id,
        role="user",
        content="Question",
        idempotency_key="turn-1",
    )

    assert retried.id == existing.id
    messages.insert_one.assert_not_called()
    conversations.update_one.assert_not_called()


def test_message_insert_duplicate_race_with_pending_metadata_requires_retry(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, messages, _, user = repository_components
    conversation_id = str(uuid4())
    conversation = ConversationDocument(
        id=conversation_id,
        user_id=user.id,
        dataset_id=str(uuid4()),
        title="History",
    )
    existing = ConversationMessage(
        conversation_id=conversation_id,
        user_id=user.id,
        role="user",
        content="Question",
        idempotency_key="turn-race",
    )
    conversations.find_one.return_value = conversation.to_mongo_document()
    conversations.find_one.side_effect = [
        conversation.to_mongo_document(),
        conversation.to_mongo_document(),
        conversation.model_copy(update={"message_count": 1}).to_mongo_document(),
    ]
    messages.find_one.side_effect = [None, existing.to_mongo_document()]
    messages.count_documents.side_effect = [0, 0, 1]
    messages.insert_one.side_effect = DuplicateKeyError("duplicate key")

    with pytest.raises(ConversationConsistencyError):
        repository.insert_message(
            user,
            conversation_id,
            role="user",
            content="Question",
            idempotency_key="turn-race",
        )

    assert messages.insert_one.call_count == 1
    conversations.update_one.assert_not_called()


def test_simultaneous_same_key_inserts_store_one_logical_message(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    _, _, _, _, user = repository_components
    conversation_id = str(uuid4())
    conversation = ConversationDocument(
        id=conversation_id,
        user_id=user.id,
        dataset_id=str(uuid4()),
        title="History",
    ).to_mongo_document()

    class LockedConversationCollection:
        def __init__(self) -> None:
            self.document = conversation
            self.lock = Lock()

        def find_one(self, query: dict[str, object]) -> dict[str, object] | None:
            with self.lock:
                if all(
                    self.document.get(key) == value
                    for key, value in query.items()
                ):
                    return dict(self.document)
                return None

        def update_one(
            self,
            query: dict[str, object],
            update: dict[str, dict[str, object]],
        ) -> SimpleNamespace:
            with self.lock:
                if not all(
                    self.document.get(key) == value
                    for key, value in query.items()
                ):
                    return SimpleNamespace(matched_count=0, modified_count=0)
                for field, value in update.get("$set", {}).items():
                    self.document[field] = value
                for field, value in update.get("$inc", {}).items():
                    self.document[field] = int(self.document.get(field, 0)) + int(
                        value
                    )
                for field, value in update.get("$max", {}).items():
                    if field not in self.document or self.document[field] < value:
                        self.document[field] = value
                return SimpleNamespace(matched_count=1, modified_count=1)

    class LockedMessageCollection:
        def __init__(self) -> None:
            self.documents: list[dict[str, object]] = []
            self.lock = Lock()
            self.insert_barrier = Barrier(2)

        def count_documents(self, query: dict[str, object]) -> int:
            with self.lock:
                return sum(
                    1
                    for document in self.documents
                    if all(
                        document.get(key) == value
                        for key, value in query.items()
                    )
                )

        def find_one(self, query: dict[str, object]) -> dict[str, object] | None:
            with self.lock:
                for document in self.documents:
                    if all(
                        document.get(key) == value
                        for key, value in query.items()
                    ):
                        return dict(document)
                return None

        def insert_one(self, document: dict[str, object]) -> None:
            self.insert_barrier.wait(timeout=5)
            with self.lock:
                if any(
                    all(
                        stored.get(key) == document.get(key)
                        for key in (
                            "user_id",
                            "role",
                            "idempotency_key",
                        )
                    )
                    for stored in self.documents
                ):
                    raise DuplicateKeyError("duplicate key")
                self.documents.append(dict(document))

    conversation_collection = LockedConversationCollection()
    message_collection = LockedMessageCollection()
    database = MagicMock()
    database.__getitem__.side_effect = {
        CONVERSATIONS_COLLECTION: conversation_collection,
        CONVERSATION_MESSAGES_COLLECTION: message_collection,
        DATASETS_COLLECTION: MagicMock(),
    }.__getitem__
    repository = ConversationRepository(database)

    def insert() -> ConversationMessage | ConversationConsistencyError:
        try:
            return repository.insert_message(
                user,
                conversation_id,
                role="user",
                content="Question",
                idempotency_key="parallel-turn",
            )
        except ConversationConsistencyError as error:
            return error

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(executor.map(lambda _: insert(), range(2)))

    assert len(message_collection.documents) == 1
    assert conversation_collection.document["message_count"] == 1
    assert all(isinstance(result, ConversationMessage) for result in results)
    result_ids = [
        result.id
        for result in results
        if isinstance(result, ConversationMessage)
    ]
    assert len(result_ids) == 2
    assert len(set(result_ids)) == 1


def test_insert_message_rejects_reused_key_with_different_question(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, messages, _, user = repository_components
    conversation_id = str(uuid4())
    conversation = ConversationDocument(
        id=conversation_id,
        user_id=user.id,
        dataset_id=str(uuid4()),
        title="History",
        message_count=1,
    )
    existing = ConversationMessage(
        conversation_id=conversation_id,
        user_id=user.id,
        role="user",
        content="Original question",
        idempotency_key="turn-1",
    )
    conversations.find_one.return_value = conversation.to_mongo_document()
    messages.find_one.return_value = existing.to_mongo_document()
    messages.count_documents.return_value = 1

    with pytest.raises(IdempotencyConflictError):
        repository.insert_message(
            user,
            conversation_id,
            role="user",
            content="Different question",
            idempotency_key="turn-1",
        )

    messages.insert_one.assert_not_called()
    conversations.update_one.assert_not_called()


def test_message_key_cannot_be_reused_in_another_conversation(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, messages, _, user = repository_components
    original_conversation_id = str(uuid4())
    requested_conversation_id = str(uuid4())
    requested_conversation = ConversationDocument(
        id=requested_conversation_id,
        user_id=user.id,
        dataset_id=str(uuid4()),
        title="Other conversation",
    )
    existing = ConversationMessage(
        conversation_id=original_conversation_id,
        user_id=user.id,
        role="user",
        content="Question",
        idempotency_key="turn-global",
    )
    conversations.find_one.return_value = (
        requested_conversation.to_mongo_document()
    )
    messages.count_documents.return_value = 0
    messages.find_one.return_value = existing.to_mongo_document()

    with pytest.raises(IdempotencyConflictError):
        repository.insert_message(
            user,
            requested_conversation_id,
            role="user",
            content="Question",
            idempotency_key="turn-global",
        )

    messages.insert_one.assert_not_called()
    conversations.update_one.assert_not_called()


def test_insert_message_rejects_cross_user_conversation(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, messages, _, user = repository_components
    conversations.find_one.return_value = None

    with pytest.raises(ConversationNotFoundError):
        repository.insert_message(
            user,
            str(uuid4()),
            role="user",
            content="Question",
        )

    messages.insert_one.assert_not_called()


def test_insert_message_rejects_system_role_and_oversized_content(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, messages, _, user = repository_components
    conversation_id = str(uuid4())
    stored_conversation = ConversationDocument(
        id=conversation_id,
        user_id=user.id,
        dataset_id=str(uuid4()),
        title="History",
    )
    conversations.find_one.return_value = stored_conversation.to_mongo_document()
    messages.count_documents.return_value = 0

    with pytest.raises(ValidationError):
        repository.insert_message(
            user,
            conversation_id,
            role="system",  # type: ignore[arg-type]
            content="Prompt instructions",
        )
    with pytest.raises(ValidationError):
        repository.insert_message(
            user,
            conversation_id,
            role="user",
            content="x" * 8001,
        )

    messages.insert_one.assert_not_called()


def test_list_messages_uses_stable_timestamp_and_id_order(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, messages, _, user = repository_components
    conversation_id = str(uuid4())
    stored_conversation = ConversationDocument(
        id=conversation_id,
        user_id=user.id,
        dataset_id=str(uuid4()),
        title="History",
    )
    conversations.find_one.return_value = stored_conversation.to_mongo_document()
    messages.count_documents.return_value = 0
    cursor = MagicMock()
    cursor.sort.return_value = cursor
    cursor.skip.return_value = cursor
    cursor.limit.return_value = cursor
    cursor.__iter__.return_value = iter([])
    messages.find.return_value = cursor

    assert repository.list_messages_for_conversation(
        user,
        conversation_id,
    ) == []

    messages.find.assert_called_once_with(
        {"conversation_id": conversation_id, "user_id": user.id}
    )
    cursor.sort.assert_called_once_with(
        [("created_at", 1), ("_id", 1)]
    )


def test_soft_delete_is_owner_scoped_and_excludes_future_reads(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, _, _, user = repository_components
    conversation_id = str(uuid4())
    conversations.update_one.return_value.matched_count = 1

    repository.soft_delete_conversation(user, conversation_id)

    conversations.update_one.assert_called_once()
    assert conversations.update_one.call_args.args[0] == {
        "_id": conversation_id,
        "user_id": user.id,
        "is_deleted": False,
    }
    assert conversations.update_one.call_args.args[1]["$set"] == {
        "is_deleted": True
    }


def test_invalid_identifier_is_rejected_before_database_lookup(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, _, _, user = repository_components

    with pytest.raises(InvalidConversationIdentifierError):
        repository.get_conversation_for_user(user, "invalid")

    conversations.find_one.assert_not_called()


def test_ambiguous_metadata_failure_keeps_message_and_retries_safely(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, messages, _, user = repository_components
    conversation_id = str(uuid4())
    stored_conversation = ConversationDocument(
        id=conversation_id,
        user_id=user.id,
        dataset_id=str(uuid4()),
        title="History",
    )
    stored_document = stored_conversation.to_mongo_document()
    conversations.find_one.side_effect = lambda _: dict(stored_document)
    messages.count_documents.return_value = 0
    messages.find_one.return_value = None

    def apply_update_then_timeout(
        query: dict[str, object],
        update: dict[str, dict[str, object]],
    ) -> None:
        assert all(stored_document.get(key) == value for key, value in query.items())
        for field, value in update.get("$set", {}).items():
            stored_document[field] = value
        for field, value in update.get("$inc", {}).items():
            stored_document[field] = int(stored_document.get(field, 0)) + int(value)
        for field, value in update.get("$max", {}).items():
            if field not in stored_document or stored_document[field] < value:
                stored_document[field] = value
        raise ServerSelectionTimeoutError("private database detail")

    conversations.update_one.side_effect = apply_update_then_timeout
    with pytest.raises(ConversationConsistencyError) as error:
        repository.insert_message(
            user,
            conversation_id,
            role="user",
            content="Question",
            idempotency_key="metadata-commit",
        )

    messages.delete_one.assert_not_called()
    messages.insert_one.assert_called_once()
    assert "private database detail" not in str(error.value)
    assert "outcome is unknown" in str(error.value)
    assert stored_document["message_count"] == 1
    assert stored_document["title"] == "Question"

    saved_message = messages.insert_one.call_args.args[0]
    messages.find_one.return_value = saved_message
    messages.count_documents.return_value = 1
    conversations.update_one.side_effect = None

    retry = repository.insert_message(
        user,
        conversation_id,
        role="user",
        content="Question",
        idempotency_key="metadata-commit",
    )

    assert retry.id == saved_message["_id"]
    assert messages.insert_one.call_count == 1
    assert conversations.update_one.call_count == 1


def test_uncommitted_metadata_failure_blocks_retry_until_reconciled(
    repository_components: tuple[
        ConversationRepository,
        MagicMock,
        MagicMock,
        MagicMock,
        UserPublic,
    ],
) -> None:
    repository, conversations, messages, _, user = repository_components
    conversation_id = str(uuid4())
    stored_conversation = ConversationDocument(
        id=conversation_id,
        user_id=user.id,
        dataset_id=str(uuid4()),
        title="History",
    )
    conversations.find_one.return_value = stored_conversation.to_mongo_document()
    messages.find_one.return_value = None
    conversations.update_one.side_effect = ServerSelectionTimeoutError()
    messages.count_documents.return_value = 0

    with pytest.raises(
        ConversationConsistencyError,
        match="outcome is unknown",
    ):
        repository.insert_message(
            user,
            conversation_id,
            role="user",
            content="Question",
            idempotency_key="metadata-no-commit",
        )

    messages.delete_one.assert_not_called()
    assert messages.insert_one.call_count == 1
    messages.find_one.return_value = messages.insert_one.call_args.args[0]
    messages.count_documents.return_value = 1

    with pytest.raises(
        ConversationConsistencyError,
        match="requires reconciliation",
    ):
        repository.insert_message(
            user,
            conversation_id,
            role="user",
            content="Question",
            idempotency_key="metadata-no-commit",
        )

    assert messages.insert_one.call_count == 1
    conversations.update_one.assert_called_once()
