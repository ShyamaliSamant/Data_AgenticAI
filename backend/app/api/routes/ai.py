from collections.abc import Awaitable, Callable
import re
from typing import Any, NoReturn

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from pymongo.database import Database
from starlette.concurrency import run_in_threadpool
from starlette.types import Message

from app.ai.base import (
    AIResponse,
    AIProviderAuthenticationError,
    AIProviderConfigurationError,
    AIProviderError,
    AIProviderRateLimitError,
    AIProviderRequestError,
    AIProviderResponseError,
    AIProviderUnavailableError,
)
from app.ai.context.builder import (
    DatasetContextBudgetError,
    build_dataset_context,
)
from app.ai.context.schemas import DatasetContext
from app.ai.factory import create_ai_provider
from app.ai.prompting import ChatPromptBudgetError, build_chat_prompt
from app.ai.query.schemas import QueryClassification
from app.ai.query.understanding import classify_query
from app.api.dependencies.auth import get_current_user
from app.core.database import get_database
from app.models.conversation import ConversationMessage
from app.models.user import UserPublic
from app.repositories.conversation_repository import (
    ConversationConsistencyError,
    ConversationNotFoundError,
    ConversationRepository,
    ConversationRepositoryError,
    DatasetNotFoundForConversationError,
    IdempotencyConflictError,
    InvalidConversationIdentifierError,
)
from app.schemas.ai import (
    AIChatRequest,
    AIChatResponse,
    MAX_CHAT_ANSWER_CHARACTERS,
)
from app.services.dataset_processor import DatasetProcessingError
from app.services.upload_storage import UploadValidationError

MAX_CHAT_REQUEST_BYTES = 32 * 1024
MAX_CHAT_RESPONSE_TOKENS = 1024
SAFE_MODEL_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}\Z")


class BoundedChatRequestRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Awaitable[Any]]:
        original_handler = super().get_route_handler()

        async def bounded_handler(request: Request) -> Any:
            content_length = request.headers.get("content-length")
            if content_length is not None:
                try:
                    declared_length = int(content_length)
                except ValueError:
                    declared_length = None
                if declared_length is not None and declared_length < 0:
                    return JSONResponse(
                        status_code=400,
                        content={"detail": "Invalid request size."},
                    )
                if (
                    declared_length is not None
                    and declared_length > MAX_CHAT_REQUEST_BYTES
                ):
                    return JSONResponse(
                        status_code=413,
                        content={"detail": "AI chat request is too large."},
                    )

            body = bytearray()
            async for chunk in request.stream():
                if len(body) + len(chunk) > MAX_CHAT_REQUEST_BYTES:
                    return JSONResponse(
                        status_code=413,
                        content={"detail": "AI chat request is too large."},
                    )
                body.extend(chunk)

            body_sent = False

            async def receive() -> Message:
                nonlocal body_sent
                if body_sent:
                    return {"type": "http.disconnect"}
                body_sent = True
                return {
                    "type": "http.request",
                    "body": bytes(body),
                    "more_body": False,
                }

            bounded_request = Request(request.scope, receive)
            return await original_handler(bounded_request)

        return bounded_handler


router = APIRouter(route_class=BoundedChatRequestRoute)


def _should_include_samples(classification: QueryClassification) -> bool:
    """
    Determine if sample rows should be included in the dataset context.

    Sample rows are useful for:
    - Questions about specific values or records
    - Examples and illustrations
    - Row-level queries (which, show me, find)

    Sample rows are NOT needed for:
    - Aggregate statistics (already in summaries)
    - Correlations (already computed)
    - Missing value analysis (already in profile)
    - Duplicate analysis (count already available)
    """
    # Include samples for overview questions (may ask for examples)
    if classification.category == "dataset_overview":
        return True

    # Include samples for column statistics (may ask "which row has highest X")
    if classification.category == "column_statistics":
        return True

    # Include samples for chart recommendations (helps show data types/ranges)
    if classification.category == "chart_recommendation":
        return True

    # Include samples for comparison questions (may need examples)
    if classification.category == "comparison":
        return True

    # Don't include for missing values, duplicates, correlations (already computed)
    return False


def _context_limitations(context: DatasetContext) -> list[str]:
    budget = context.budget
    limitations = []
    if budget.sensitive_columns_omitted:
        limitations.append("Potentially sensitive columns were excluded.")
    if budget.columns_omitted:
        limitations.append("Some columns were omitted to respect context limits.")
    if budget.sample_rows_omitted:
        limitations.append(
            "Row samples were omitted; answers rely on summaries and EDA results."
        )
    if budget.insights_omitted:
        limitations.append("Some EDA insights were omitted to respect context limits.")
    if budget.correlations_omitted:
        limitations.append("Some correlation results were omitted to respect context limits.")
    if budget.cell_values_truncated:
        limitations.append("Some long dataset values were truncated.")
    if budget.unsupported_values_omitted:
        limitations.append("Some unsupported dataset values were omitted.")
    return limitations


def _local_answer(
    request: AIChatRequest,
    classification: QueryClassification,
    context: DatasetContext,
    limitations: list[str],
    conversation_id: str,
) -> AIChatResponse | None:
    """
    Determine if a local deterministic answer is appropriate.

    Returns None to allow the LLM to handle the query.
    Only returns a local answer for cases where:
    1. The request is fundamentally impossible with available data
    2. A deterministic answer is more appropriate than LLM generation
    """
    answer: str | None = None

    # Only provide local fallback for truly impossible queries
    # Remove blanket "unsupported" and "ambiguous" rejections
    # Let the LLM handle conversational, general, and unclear queries

    if classification.category == "trend_analysis":
        # Trend analysis requires time-series data we don't have
        answer = (
            "The available context does not contain time-series data or computed trends. "
            "I can help with correlations, distributions, and other statistical analysis "
            "from the available dataset summaries."
        )
        limitations.append("Trend analysis requires time-series data not in the context.")
    elif (
        classification.category == "correlation"
        and not context.correlations
    ):
        # Cannot answer correlation questions without correlation data
        answer = (
            "No correlation results are available for this dataset. "
            "This may be because the dataset lacks numeric columns with sufficient variation. "
            "I can help with column statistics, missing values, or data quality instead."
        )
    elif (
        classification.category == "comparison"
        and len(classification.referenced_columns) < 2
        and classification.status == "classified"
    ):
        # Comparison explicitly requested but columns not identified
        answer = (
            f"I found {len(classification.referenced_columns)} column reference, but comparisons need at least two. "
            "Please specify which columns you'd like to compare, or ask me to suggest interesting comparisons."
        )

    # NOTE: Removed automatic rejection for "unsupported" and "ambiguous" status
    # These now proceed to LLM for intelligent handling

    if answer is None:
        return None

    limitations.append(
        "This response was determined without an external AI provider call."
    )
    return AIChatResponse(
        answer=answer,
        dataset_id=request.dataset_id,
        conversation_id=conversation_id,
        query_category=classification.category,
        query_status=classification.status,
        referenced_columns=classification.referenced_columns,
        limitations=limitations,
    )


def _safe_provider_error(error: AIProviderError) -> HTTPException:
    if isinstance(error, AIProviderConfigurationError):
        return HTTPException(
            status_code=503,
            detail="AI service is not configured.",
        )
    if isinstance(error, AIProviderRateLimitError):
        return HTTPException(
            status_code=503,
            detail="AI service is temporarily rate-limited.",
        )
    if isinstance(error, AIProviderUnavailableError):
        return HTTPException(
            status_code=503,
            detail="AI service is temporarily unavailable.",
        )
    if isinstance(error, AIProviderAuthenticationError):
        return HTTPException(
            status_code=503,
            detail="AI service is temporarily unavailable.",
        )
    if isinstance(error, AIProviderRequestError):
        return HTTPException(
            status_code=502,
            detail="AI service could not process the request.",
        )
    if isinstance(error, AIProviderResponseError):
        return HTTPException(
            status_code=502,
            detail="AI service returned an invalid response.",
        )
    return HTTPException(
        status_code=503,
        detail="AI service is temporarily unavailable.",
    )


def _conversation_title(message: str) -> str:
    return " ".join(message.split())[:120]


def _response_from_saved_message(
    message: ConversationMessage,
    dataset_id: str,
) -> AIChatResponse:
    if message.query_category is None or message.query_status is None:
        raise _safe_provider_error(AIProviderResponseError())
    return AIChatResponse(
        answer=message.content,
        dataset_id=dataset_id,
        conversation_id=message.conversation_id,
        query_category=message.query_category,
        query_status=message.query_status,
        referenced_columns=message.referenced_columns,
        provider=message.provider,
        model=message.model,
        limitations=message.limitations or [],
    )


def _raise_conversation_error(error: Exception) -> NoReturn:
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
                "Conversation persistence may require reconciliation. "
                "Retry with the same idempotency key."
            ),
        ) from None
    if isinstance(error, ConversationRepositoryError):
        raise HTTPException(
            status_code=503,
            detail="Conversation storage is temporarily unavailable.",
        ) from None
    raise error


@router.post("/chat", response_model=AIChatResponse)
async def ai_chat(
    chat_request: AIChatRequest,
    current_user: UserPublic = Depends(get_current_user),
    database: Database = Depends(get_database),
) -> AIChatResponse:
    repository = ConversationRepository(database)
    conversation_id = (
        str(chat_request.conversation_id)
        if chat_request.conversation_id is not None
        else None
    )
    dataset_id = str(chat_request.dataset_id)
    idempotency_key = chat_request.idempotency_key
    try:
        if conversation_id is None:
            conversation = await run_in_threadpool(
                repository.create_conversation,
                current_user,
                dataset_id,
                _conversation_title(chat_request.message),
                idempotency_key=idempotency_key,
            )
        else:
            conversation = await run_in_threadpool(
                repository.get_conversation_for_user,
                current_user,
                conversation_id,
            )
            if conversation.dataset_id != dataset_id:
                raise ConversationNotFoundError("Conversation was not found.")

        if conversation.is_deleted:
            raise ConversationNotFoundError("Conversation was not found.")

        if idempotency_key is not None:
            saved_question = await run_in_threadpool(
                repository.get_message_for_idempotency,
                current_user,
                conversation.id,
                idempotency_key,
                "user",
            )
            if (
                saved_question is not None
                and saved_question.content != chat_request.message
            ):
                raise IdempotencyConflictError(
                    "Idempotency key was already used for a different request."
                )
            saved_answer = await run_in_threadpool(
                repository.get_message_for_idempotency,
                current_user,
                conversation.id,
                idempotency_key,
                "assistant",
            )
            if saved_answer is not None:
                return _response_from_saved_message(saved_answer, dataset_id)
        else:
            saved_question = None

    except DatasetNotFoundForConversationError:
        raise HTTPException(
            status_code=404,
            detail="Uploaded dataset was not found.",
        ) from None
    except (
        IdempotencyConflictError,
        ConversationNotFoundError,
        InvalidConversationIdentifierError,
        ConversationRepositoryError,
    ) as error:
        _raise_conversation_error(error)

    try:
        # First build context without samples to get classification
        context_without_samples = await run_in_threadpool(
            build_dataset_context,
            dataset_id,
            current_user,
            database,
            include_samples=False,
        )
    except (UploadValidationError, DatasetProcessingError) as error:
        if error.status_code == 404:
            detail = "Uploaded dataset was not found."
        elif error.status_code == 413:
            detail = "Dataset exceeds the supported processing limits."
        else:
            detail = "Uploaded dataset could not be processed."
        raise HTTPException(status_code=error.status_code, detail=detail) from None
    except DatasetContextBudgetError:
        raise HTTPException(
            status_code=413,
            detail="Dataset context exceeds the configured size limit.",
        ) from None

    # Classify query to determine if samples would be helpful
    classification = classify_query(chat_request.message, context_without_samples)

    # Rebuild context with samples if appropriate
    include_samples = _should_include_samples(classification)
    if include_samples:
        try:
            context = await run_in_threadpool(
                build_dataset_context,
                dataset_id,
                current_user,
                database,
                include_samples=True,
            )
            # Update classification with new context (may identify more columns)
            classification = classify_query(chat_request.message, context)
        except DatasetContextBudgetError:
            # If samples push us over budget, fall back to no samples
            context = context_without_samples
    else:
        context = context_without_samples

    limitations = _context_limitations(context)
    local_response = _local_answer(
        chat_request,
        classification,
        context,
        limitations,
        conversation.id,
    )

    try:
        if saved_question is None:
            await run_in_threadpool(
                repository.insert_message,
                current_user,
                conversation.id,
                role="user",
                content=chat_request.message,
                query_category=classification.category,
                query_status=classification.status,
                referenced_columns=classification.referenced_columns,
                idempotency_key=idempotency_key,
            )
    except (
        IdempotencyConflictError,
        ConversationNotFoundError,
        InvalidConversationIdentifierError,
        ConversationRepositoryError,
    ) as error:
        _raise_conversation_error(error)

    if local_response is not None:
        try:
            saved_answer = await run_in_threadpool(
                repository.insert_message,
                current_user,
                conversation.id,
                role="assistant",
                content=local_response.answer,
                query_category=local_response.query_category,
                query_status=local_response.query_status,
                referenced_columns=local_response.referenced_columns,
                limitations=local_response.limitations,
                idempotency_key=idempotency_key,
            )
        except (
            IdempotencyConflictError,
            ConversationNotFoundError,
            InvalidConversationIdentifierError,
            ConversationRepositoryError,
        ) as error:
            _raise_conversation_error(error)
        return _response_from_saved_message(saved_answer, dataset_id)

    try:
        system_instruction, messages = build_chat_prompt(
            context,
            chat_request.message,
        )
        provider = create_ai_provider()
        generated = await provider.generate_response(
            messages=messages,
            system_instruction=system_instruction,
            temperature=0.2,
            max_tokens=MAX_CHAT_RESPONSE_TOKENS,
        )
    except ChatPromptBudgetError:
        raise HTTPException(
            status_code=413,
            detail="Dataset context exceeds the configured size limit.",
        ) from None
    except (AIProviderError, TimeoutError) as error:
        if isinstance(error, AIProviderError):
            raise _safe_provider_error(error) from None
        raise HTTPException(
            status_code=503,
            detail="AI service is temporarily unavailable.",
        ) from None

    if (
        not isinstance(generated, AIResponse)
        or not isinstance(generated.content, str)
        or not generated.content.strip()
        or not isinstance(generated.provider, str)
        or generated.provider not in {"gemini", "groq", "openai"}
        or not isinstance(generated.model, str)
        or not SAFE_MODEL_NAME.fullmatch(generated.model)
    ):
        raise _safe_provider_error(AIProviderResponseError())

    answer = generated.content
    if len(answer) > MAX_CHAT_ANSWER_CHARACTERS:
        answer = answer[: MAX_CHAT_ANSWER_CHARACTERS - 3] + "..."
        limitations.append("The answer was truncated to fit the response limit.")

    response = AIChatResponse(
        answer=answer,
        dataset_id=dataset_id,
        conversation_id=conversation.id,
        query_category=classification.category,
        query_status=classification.status,
        referenced_columns=classification.referenced_columns,
        provider=generated.provider,
        model=generated.model,
        limitations=limitations,
    )
    try:
        saved_answer = await run_in_threadpool(
            repository.insert_message,
            current_user,
            conversation.id,
            role="assistant",
            content=response.answer,
            query_category=response.query_category,
            query_status=response.query_status,
            referenced_columns=response.referenced_columns,
            limitations=response.limitations,
            provider=response.provider,
            model=response.model,
            idempotency_key=idempotency_key,
        )
    except (
        IdempotencyConflictError,
        ConversationNotFoundError,
        InvalidConversationIdentifierError,
        ConversationRepositoryError,
    ) as error:
        _raise_conversation_error(error)
    return _response_from_saved_message(saved_answer, dataset_id)
