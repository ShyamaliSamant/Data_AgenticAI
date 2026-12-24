from typing import NoReturn
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pymongo.database import Database
from starlette.concurrency import run_in_threadpool

from app.api.dependencies.auth import get_current_user
from app.core.database import get_database
from app.models.conversation import ConversationDocument, ConversationMessage
from app.models.user import UserPublic
from app.repositories.conversation_repository import (
    MAX_PAGE_OFFSET,
    MAX_PAGE_SIZE,
    ConversationConsistencyError,
    ConversationNotFoundError,
    ConversationRepository,
    ConversationRepositoryError,
    IdempotencyConflictError,
    InvalidConversationIdentifierError,
)
from app.schemas.conversations import (
    ConversationCreateRequest,
    ConversationDetailResponse,
    ConversationListResponse,
    ConversationMessageResponse,
    ConversationRenameRequest,
    ConversationResponse,
)

router = APIRouter()


def _raise_repository_error(error: Exception) -> NoReturn:
    if isinstance(error, IdempotencyConflictError):
        raise HTTPException(
            status_code=409,
            detail="Idempotency key was already used for a different request.",
        ) from None
    if isinstance(
        error,
        (ConversationNotFoundError, InvalidConversationIdentifierError),
    ):
        raise HTTPException(
            status_code=404,
            detail="Conversation was not found.",
        ) from None
    if isinstance(error, ConversationConsistencyError):
        raise HTTPException(
            status_code=503,
            detail=(
                "Conversation storage could not be reconciled. "
                "Please retry with the same idempotency key."
            ),
        ) from None
    if isinstance(error, ConversationRepositoryError):
        raise HTTPException(
            status_code=503,
            detail="Conversation storage is temporarily unavailable.",
        ) from None
    raise error


def _conversation_response(
    conversation: ConversationDocument,
) -> ConversationResponse:
    return ConversationResponse(
        id=conversation.id,
        dataset_id=conversation.dataset_id,
        title=conversation.title,
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
        message_count=conversation.message_count,
    )


def _message_response(message: ConversationMessage) -> ConversationMessageResponse:
    return ConversationMessageResponse(
        id=message.id,
        role=message.role,
        content=message.content,
        query_category=message.query_category,
        query_status=message.query_status,
        referenced_columns=message.referenced_columns,
        limitations=message.limitations,
        provider=message.provider,
        model=message.model,
        created_at=message.created_at,
    )


def _bounded_offset(page: int, page_size: int) -> int:
    offset = (page - 1) * page_size
    if offset > MAX_PAGE_OFFSET:
        raise HTTPException(
            status_code=422,
            detail="Invalid pagination parameters.",
        )
    return offset


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ConversationResponse,
)
async def create_conversation(
    request: ConversationCreateRequest,
    current_user: UserPublic = Depends(get_current_user),
    database: Database = Depends(get_database),
) -> ConversationResponse:
    repository = ConversationRepository(database)
    try:
        conversation = await run_in_threadpool(
            repository.create_conversation,
            current_user,
            str(request.dataset_id),
            request.title,
            idempotency_key=request.idempotency_key,
        )
    except (
        ConversationNotFoundError,
        InvalidConversationIdentifierError,
        ConversationRepositoryError,
    ) as error:
        _raise_repository_error(error)
    return _conversation_response(conversation)


@router.get("", response_model=ConversationListResponse)
async def list_conversations(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=MAX_PAGE_SIZE),
    dataset_id: UUID | None = None,
    current_user: UserPublic = Depends(get_current_user),
    database: Database = Depends(get_database),
) -> ConversationListResponse:
    offset = _bounded_offset(page, page_size)
    repository = ConversationRepository(database)
    try:
        conversations = await run_in_threadpool(
            repository.list_conversations_for_user,
            current_user,
            limit=page_size,
            offset=offset,
            dataset_id=str(dataset_id) if dataset_id is not None else None,
        )
        total = await run_in_threadpool(
            repository.count_conversations_for_user,
            current_user,
            dataset_id=str(dataset_id) if dataset_id is not None else None,
        )
    except (
        ConversationNotFoundError,
        InvalidConversationIdentifierError,
        ConversationRepositoryError,
    ) as error:
        _raise_repository_error(error)
    return ConversationListResponse(
        items=[_conversation_response(item) for item in conversations],
        page=page,
        page_size=page_size,
        total=total,
    )


@router.get("/{conversation_id}", response_model=ConversationDetailResponse)
async def get_conversation(
    conversation_id: str,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=MAX_PAGE_SIZE),
    current_user: UserPublic = Depends(get_current_user),
    database: Database = Depends(get_database),
) -> ConversationDetailResponse:
    offset = _bounded_offset(page, page_size)
    repository = ConversationRepository(database)
    try:
        conversation = await run_in_threadpool(
            repository.get_conversation_for_user,
            current_user,
            conversation_id,
        )
        messages = await run_in_threadpool(
            repository.list_messages_for_conversation,
            current_user,
            conversation_id,
            limit=page_size,
            offset=offset,
        )
    except (
        ConversationNotFoundError,
        InvalidConversationIdentifierError,
        ConversationRepositoryError,
    ) as error:
        _raise_repository_error(error)
    return ConversationDetailResponse(
        **_conversation_response(conversation).model_dump(),
        messages=[_message_response(item) for item in messages],
        message_page=page,
        message_page_size=page_size,
    )


@router.patch("/{conversation_id}", response_model=ConversationResponse)
async def rename_conversation(
    conversation_id: str,
    request: ConversationRenameRequest,
    current_user: UserPublic = Depends(get_current_user),
    database: Database = Depends(get_database),
) -> ConversationResponse:
    repository = ConversationRepository(database)
    try:
        conversation = await run_in_threadpool(
            repository.update_conversation_title,
            current_user,
            conversation_id,
            request.title,
        )
    except (
        ConversationNotFoundError,
        InvalidConversationIdentifierError,
        ConversationRepositoryError,
    ) as error:
        _raise_repository_error(error)
    return _conversation_response(conversation)


@router.delete(
    "/{conversation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
async def delete_conversation(
    conversation_id: str,
    current_user: UserPublic = Depends(get_current_user),
    database: Database = Depends(get_database),
) -> Response:
    repository = ConversationRepository(database)
    try:
        await run_in_threadpool(
            repository.soft_delete_conversation,
            current_user,
            conversation_id,
        )
    except (
        ConversationNotFoundError,
        InvalidConversationIdentifierError,
        ConversationRepositoryError,
    ) as error:
        _raise_repository_error(error)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
