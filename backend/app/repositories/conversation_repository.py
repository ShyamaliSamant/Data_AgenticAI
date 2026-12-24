from datetime import datetime, timezone
from typing import Literal

from pydantic import ValidationError
from pymongo import ASCENDING, DESCENDING, ReturnDocument
from pymongo.collection import Collection
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.ai.query.schemas import ColumnReference, QueryCategory, QueryStatus
from app.core.database import (
    CONVERSATION_MESSAGES_COLLECTION,
    CONVERSATIONS_COLLECTION,
    DATASETS_COLLECTION,
)
from app.models.conversation import (
    ConversationDocument,
    ConversationMessage,
    normalize_conversation_title,
    normalize_utc_datetime,
    normalize_uuid_identifier,
)
from app.models.user import UserPublic

DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 100
MAX_PAGE_OFFSET = 10_000


class ConversationNotFoundError(Exception):
    pass


class DatasetNotFoundForConversationError(ConversationNotFoundError):
    pass


class InvalidConversationIdentifierError(ValueError):
    pass


class ConversationRepositoryError(Exception):
    pass


class ConversationConsistencyError(ConversationRepositoryError):
    pass


class IdempotencyConflictError(ConversationRepositoryError):
    pass


def _identifier(value: str) -> str:
    try:
        normalized = normalize_uuid_identifier(value)
    except ValueError:
        raise InvalidConversationIdentifierError(
            "Conversation or dataset identifier must be a UUID."
        ) from None
    if not isinstance(normalized, str):
        raise InvalidConversationIdentifierError(
            "Conversation or dataset identifier must be a UUID."
        )
    return normalized


def _user_id(current_user: UserPublic) -> str:
    return _identifier(current_user.id)


def _validate_pagination(limit: int, offset: int) -> None:
    if (
        not isinstance(limit, int)
        or isinstance(limit, bool)
        or not 1 <= limit <= MAX_PAGE_SIZE
    ):
        raise ValueError(f"limit must be between 1 and {MAX_PAGE_SIZE}.")
    if (
        not isinstance(offset, int)
        or isinstance(offset, bool)
        or not 0 <= offset <= MAX_PAGE_OFFSET
    ):
        raise ValueError(f"offset must be between 0 and {MAX_PAGE_OFFSET}.")


def _conversation_filter(user_id: str, conversation_id: str) -> dict[str, object]:
    return {
        "_id": conversation_id,
        "user_id": user_id,
        "is_deleted": False,
    }


def _stored_conversation(document: dict[str, object]) -> ConversationDocument:
    try:
        return ConversationDocument.model_validate(document)
    except ValidationError:
        raise ConversationRepositoryError(
            "Stored conversation data is invalid."
        ) from None


def _stored_message(document: dict[str, object]) -> ConversationMessage:
    try:
        return ConversationMessage.model_validate(document)
    except ValidationError:
        raise ConversationRepositoryError(
            "Stored conversation message data is invalid."
        ) from None


class ConversationRepository:
    def __init__(self, database: Database) -> None:
        self._conversations: Collection = database[CONVERSATIONS_COLLECTION]
        self._messages: Collection = database[CONVERSATION_MESSAGES_COLLECTION]
        self._datasets: Collection = database[DATASETS_COLLECTION]

    def create_conversation(
        self,
        current_user: UserPublic,
        dataset_id: str,
        title: str = "New conversation",
        *,
        idempotency_key: str | None = None,
    ) -> ConversationDocument:
        user_id = _user_id(current_user)
        normalized_dataset_id = _identifier(dataset_id)
        normalized_title = normalize_conversation_title(title)
        if not isinstance(normalized_title, str):
            raise ValueError("Conversation title must be a string.")
        try:
            owned_dataset = self._datasets.find_one(
                {
                    "dataset_id": normalized_dataset_id,
                    "user_id": user_id,
                }
            )
        except PyMongoError:
            raise ConversationRepositoryError(
                "Conversation storage is unavailable."
            ) from None
        if owned_dataset is None:
            raise DatasetNotFoundForConversationError(
                "The dataset was not found for this user."
            )

        if idempotency_key is not None:
            existing = self.get_conversation_for_creation_idempotency(
                current_user,
                idempotency_key,
            )
            if existing is not None:
                if existing.is_deleted:
                    raise ConversationNotFoundError(
                        "Conversation was not found."
                    )
                if (
                    existing.dataset_id != normalized_dataset_id
                    or existing.title != normalized_title
                ):
                    raise IdempotencyConflictError(
                        "Idempotency key was already used for a different request."
                    )
                return existing

        conversation = ConversationDocument(
            user_id=user_id,
            dataset_id=normalized_dataset_id,
            title=normalized_title,
            creation_idempotency_key=idempotency_key,
        )
        try:
            self._conversations.insert_one(conversation.to_mongo_document())
        except DuplicateKeyError:
            if idempotency_key is not None:
                existing = self.get_conversation_for_creation_idempotency(
                    current_user,
                    idempotency_key,
                )
                if existing is not None:
                    if existing.is_deleted:
                        raise ConversationNotFoundError(
                            "Conversation was not found."
                        )
                    if (
                        existing.dataset_id != normalized_dataset_id
                        or existing.title != normalized_title
                    ):
                        raise IdempotencyConflictError(
                            "Idempotency key was already used for a different request."
                        )
                    return existing
            raise ConversationRepositoryError(
                "The conversation could not be created."
            ) from None
        except PyMongoError:
            raise ConversationRepositoryError(
                "The conversation could not be created."
            ) from None
        return conversation

    def get_conversation_for_creation_idempotency(
        self,
        current_user: UserPublic,
        idempotency_key: str,
    ) -> ConversationDocument | None:
        user_id = _user_id(current_user)
        try:
            document = self._conversations.find_one(
                {
                    "user_id": user_id,
                    "creation_idempotency_key": idempotency_key,
                }
            )
        except PyMongoError:
            raise ConversationRepositoryError(
                "Conversation storage is unavailable."
            ) from None
        if document is None:
            return None
        return _stored_conversation(document)

    def count_conversations_for_user(
        self,
        current_user: UserPublic,
        *,
        dataset_id: str | None = None,
    ) -> int:
        user_id = _user_id(current_user)
        query: dict[str, object] = {
            "user_id": user_id,
            "is_deleted": False,
        }
        if dataset_id is not None:
            query["dataset_id"] = _identifier(dataset_id)
        try:
            return self._conversations.count_documents(query)
        except PyMongoError:
            raise ConversationRepositoryError(
                "Conversation storage is unavailable."
            ) from None

    def get_conversation_for_user(
        self,
        current_user: UserPublic,
        conversation_id: str,
    ) -> ConversationDocument:
        user_id = _user_id(current_user)
        normalized_conversation_id = _identifier(conversation_id)
        try:
            document = self._conversations.find_one(
                _conversation_filter(user_id, normalized_conversation_id)
            )
        except PyMongoError:
            raise ConversationRepositoryError(
                "Conversation storage is unavailable."
            ) from None
        if document is None:
            raise ConversationNotFoundError("Conversation was not found.")
        return _stored_conversation(document)

    def list_conversations_for_user(
        self,
        current_user: UserPublic,
        *,
        limit: int = DEFAULT_PAGE_SIZE,
        offset: int = 0,
        dataset_id: str | None = None,
    ) -> list[ConversationDocument]:
        _validate_pagination(limit, offset)
        user_id = _user_id(current_user)
        query: dict[str, object] = {
            "user_id": user_id,
            "is_deleted": False,
        }
        if dataset_id is not None:
            query["dataset_id"] = _identifier(dataset_id)

        try:
            cursor = (
                self._conversations.find(query)
                .sort(
                    [
                        ("updated_at", DESCENDING),
                        ("_id", DESCENDING),
                    ]
                )
                .skip(offset)
                .limit(limit)
            )
            return [_stored_conversation(document) for document in cursor]
        except PyMongoError:
            raise ConversationRepositoryError(
                "Conversation storage is unavailable."
            ) from None

    def update_conversation_title(
        self,
        current_user: UserPublic,
        conversation_id: str,
        title: str,
    ) -> ConversationDocument:
        user_id = _user_id(current_user)
        normalized_conversation_id = _identifier(conversation_id)
        normalized_title = normalize_conversation_title(title)
        if not isinstance(normalized_title, str):
            raise ValueError("Conversation title must be a string.")
        try:
            document = self._conversations.find_one_and_update(
                _conversation_filter(user_id, normalized_conversation_id),
                {
                    "$set": {"title": normalized_title},
                    "$max": {"updated_at": datetime.now(timezone.utc)},
                },
                return_document=ReturnDocument.AFTER,
            )
        except PyMongoError:
            raise ConversationRepositoryError(
                "The conversation title could not be updated."
            ) from None
        if document is None:
            raise ConversationNotFoundError("Conversation was not found.")
        return _stored_conversation(document)

    def update_conversation_timestamp(
        self,
        current_user: UserPublic,
        conversation_id: str,
        updated_at: datetime | None = None,
    ) -> None:
        user_id = _user_id(current_user)
        normalized_conversation_id = _identifier(conversation_id)
        timestamp = normalize_utc_datetime(
            updated_at if updated_at is not None else datetime.now(timezone.utc)
        )
        try:
            result = self._conversations.update_one(
                _conversation_filter(user_id, normalized_conversation_id),
                {"$max": {"updated_at": timestamp}},
            )
        except PyMongoError:
            raise ConversationRepositoryError(
                "The conversation timestamp could not be updated."
            ) from None
        if result.matched_count != 1:
            raise ConversationNotFoundError("Conversation was not found.")

    def insert_message(
        self,
        current_user: UserPublic,
        conversation_id: str,
        *,
        role: Literal["user", "assistant"],
        content: str,
        query_category: QueryCategory | None = None,
        query_status: QueryStatus | None = None,
        referenced_columns: list[ColumnReference] | None = None,
        limitations: list[str] | None = None,
        provider: Literal["gemini", "groq", "openai"] | None = None,
        model: str | None = None,
        idempotency_key: str | None = None,
    ) -> ConversationMessage:
        """Store message and metadata without requiring MongoDB transactions.

        If the metadata update outcome is ambiguous, keep the message and reject
        retries while its persisted count disagrees with conversation metadata.
        """
        user_id = _user_id(current_user)
        normalized_conversation_id = _identifier(conversation_id)
        conversation = self.get_conversation_for_user(
            current_user,
            normalized_conversation_id,
        )
        self._ensure_message_count_matches(
            normalized_conversation_id,
            user_id,
            conversation.message_count,
        )
        if idempotency_key is not None:
            existing = self.get_message_for_idempotency(
                current_user,
                normalized_conversation_id,
                idempotency_key,
                role,
            )
            if existing is not None:
                self._validate_idempotent_message(
                    existing,
                    role,
                    content,
                    normalized_conversation_id,
                )
                return existing
        message = ConversationMessage(
            conversation_id=normalized_conversation_id,
            user_id=user_id,
            role=role,
            content=content,
            query_category=query_category,
            query_status=query_status,
            referenced_columns=referenced_columns or [],
            limitations=limitations,
            provider=provider,
            model=model,
            idempotency_key=idempotency_key,
        )

        try:
            self._messages.insert_one(message.to_mongo_document())
        except DuplicateKeyError:
            if idempotency_key is not None:
                existing = self.get_message_for_idempotency(
                    current_user,
                    normalized_conversation_id,
                    idempotency_key,
                    role,
                )
                if existing is not None:
                    self._validate_idempotent_message(
                        existing,
                        role,
                        content,
                        normalized_conversation_id,
                    )
                    return existing
            raise ConversationRepositoryError(
                "The conversation message could not be stored."
            ) from None
        except PyMongoError:
            self._rollback_message(message, user_id)
            raise ConversationRepositoryError(
                "The conversation message could not be stored."
            ) from None

        try:
            update_filter = _conversation_filter(
                user_id,
                normalized_conversation_id,
            )
            update: dict[str, object] = {
                "$inc": {"message_count": 1},
                "$max": {"updated_at": message.created_at},
            }
            if role == "user" and conversation.message_count == 0:
                update_filter["message_count"] = 0
                update["$set"] = {
                    "title": " ".join(content.split())[:120]
                }
            result = self._conversations.update_one(
                update_filter,
                update,
            )
        except PyMongoError:
            raise ConversationConsistencyError(
                "The conversation update outcome is unknown; message metadata "
                "may require reconciliation."
            ) from None

        if (
            result.matched_count != 1
            and role == "user"
            and conversation.message_count == 0
        ):
            try:
                result = self._conversations.update_one(
                    _conversation_filter(user_id, normalized_conversation_id),
                    {
                        "$inc": {"message_count": 1},
                        "$max": {"updated_at": message.created_at},
                    },
                )
            except PyMongoError:
                raise ConversationConsistencyError(
                    "The conversation update outcome is unknown; message "
                    "metadata may require reconciliation."
                ) from None

        if result.matched_count != 1:
            self._rollback_message(message, user_id)
            raise ConversationNotFoundError("Conversation was not found.")
        return message

    def get_message_for_idempotency(
        self,
        current_user: UserPublic,
        conversation_id: str,
        idempotency_key: str,
        role: Literal["user", "assistant"],
    ) -> ConversationMessage | None:
        user_id = _user_id(current_user)
        normalized_conversation_id = _identifier(conversation_id)
        conversation = self.get_conversation_for_user(
            current_user,
            normalized_conversation_id,
        )
        try:
            document = self._messages.find_one(
                {
                    "user_id": user_id,
                    "role": role,
                    "idempotency_key": idempotency_key,
                }
            )
        except PyMongoError:
            raise ConversationRepositoryError(
                "Conversation storage is unavailable."
            ) from None
        if document is None:
            return None
        if document.get("conversation_id") != normalized_conversation_id:
            raise IdempotencyConflictError(
                "Idempotency key was already used for a different request."
            )
        self._ensure_message_count_matches(
            normalized_conversation_id,
            user_id,
            conversation.message_count,
        )
        return _stored_message(document)

    def _ensure_message_count_matches(
        self,
        conversation_id: str,
        user_id: str,
        expected_count: int,
    ) -> None:
        try:
            actual_count = self._messages.count_documents(
                {
                    "conversation_id": conversation_id,
                    "user_id": user_id,
                }
            )
        except PyMongoError:
            raise ConversationRepositoryError(
                "Conversation storage is unavailable."
            ) from None
        if actual_count != expected_count:
            raise ConversationConsistencyError(
                "Conversation message metadata requires reconciliation."
            )

    @staticmethod
    def _validate_idempotent_message(
        existing: ConversationMessage,
        role: Literal["user", "assistant"],
        content: str,
        conversation_id: str,
    ) -> None:
        if (
            existing.conversation_id != conversation_id
            or role == "user" and existing.content != content
        ):
            raise IdempotencyConflictError(
                "Idempotency key was already used for a different request."
            )

    def list_messages_for_conversation(
        self,
        current_user: UserPublic,
        conversation_id: str,
        *,
        limit: int = DEFAULT_PAGE_SIZE,
        offset: int = 0,
    ) -> list[ConversationMessage]:
        _validate_pagination(limit, offset)
        user_id = _user_id(current_user)
        normalized_conversation_id = _identifier(conversation_id)
        self.get_conversation_for_user(current_user, normalized_conversation_id)
        try:
            cursor = (
                self._messages.find(
                    {
                        "conversation_id": normalized_conversation_id,
                        "user_id": user_id,
                    }
                )
                .sort(
                    [
                        ("created_at", ASCENDING),
                        ("_id", ASCENDING),
                    ]
                )
                .skip(offset)
                .limit(limit)
            )
            return [_stored_message(document) for document in cursor]
        except PyMongoError:
            raise ConversationRepositoryError(
                "Conversation storage is unavailable."
            ) from None

    def soft_delete_conversation(
        self,
        current_user: UserPublic,
        conversation_id: str,
    ) -> None:
        user_id = _user_id(current_user)
        normalized_conversation_id = _identifier(conversation_id)
        try:
            result = self._conversations.update_one(
                _conversation_filter(user_id, normalized_conversation_id),
                {
                    "$set": {"is_deleted": True},
                    "$max": {"updated_at": datetime.now(timezone.utc)},
                },
            )
        except PyMongoError:
            raise ConversationRepositoryError(
                "The conversation could not be deleted."
            ) from None
        if result.matched_count != 1:
            raise ConversationNotFoundError("Conversation was not found.")

    def _rollback_message(
        self,
        message: ConversationMessage,
        user_id: str,
    ) -> None:
        try:
            self._messages.delete_one(
                {
                    "_id": message.id,
                    "conversation_id": message.conversation_id,
                    "user_id": user_id,
                }
            )
        except PyMongoError:
            raise ConversationConsistencyError(
                "The message write could not be confirmed or rolled back; "
                "manual reconciliation may be required."
            ) from None
