import logging
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.api.dependencies.auth import get_current_user
from app.api.dependencies.datasets import get_owned_dataset
from app.core.database import DATASETS_COLLECTION, get_database
from app.services.dataset_processor import (
    DatasetProcessingError,
    profile_uploaded_dataset,
)
from app.services.eda_service import generate_dataset_eda
from app.models.dataset import DatasetDocument
from app.models.user import UserPublic
from app.services.upload_storage import (
    UploadValidationError,
    cleanup_uploaded_dataset,
    purge_quarantined_dataset_file,
    quarantine_dataset_file,
    restore_quarantined_dataset_file,
    store_uploaded_dataset,
)

logger = logging.getLogger(__name__)
router = APIRouter()


class DatasetSummary(BaseModel):
    upload_id: str
    filename: str
    file_type: str
    size_bytes: int
    created_at: str


class DatasetListResponse(BaseModel):
    items: list[DatasetSummary]
    page: int
    page_size: int
    total: int


class DatasetUploadResponse(BaseModel):
    upload_id: str
    filename: str
    file_type: str
    size_bytes: int
    status: str


class DatasetShapeResponse(BaseModel):
    rows: int
    columns: int


class DatasetColumnProfile(BaseModel):
    name: str
    dtype: str
    missing_count: int
    missing_percentage: float
    unique_count: int
    category: str


class DatasetQualityResponse(BaseModel):
    total_missing_values: int
    duplicate_rows: int
    duplicate_percentage: float


class DatasetProfileResponse(BaseModel):
    upload_id: str
    filename: str
    file_type: str
    shape: DatasetShapeResponse
    preview: list[dict[str, Any]]
    columns: list[DatasetColumnProfile]
    quality: DatasetQualityResponse
    numeric_columns: list[str]
    categorical_columns: list[str]


class DatasetOverviewResponse(BaseModel):
    total_rows: int
    total_columns: int
    numeric_columns: int
    categorical_columns: int
    datetime_columns: int
    memory_usage_bytes: int


class NumericColumnEDA(BaseModel):
    count: int
    mean: float | None
    median: float | None
    mode: int | float | None
    standard_deviation: float | None
    variance: float | None
    minimum: float | None
    maximum: float | None
    percentiles: dict[str, float | None]
    skewness: float | None
    missing_count: int
    infinite_count: int


class CategoryFrequency(BaseModel):
    value: Any
    count: int


class CategoricalColumnEDA(BaseModel):
    count: int
    unique_count: int
    most_frequent_value: Any
    most_frequent_count: int
    top_categories: list[CategoryFrequency]
    missing_count: int


class DatasetEDAQualityResponse(BaseModel):
    total_missing_values: int
    duplicate_rows: int
    duplicate_percentage: float
    completeness_percentage: float


class DatasetEDAInsight(BaseModel):
    type: str
    severity: str
    title: str
    description: str
    related_columns: list[str]


class DatasetEDAResponse(BaseModel):
    upload_id: str
    filename: str
    file_type: str
    overview: DatasetOverviewResponse
    numeric_analysis: dict[str, NumericColumnEDA]
    categorical_analysis: dict[str, CategoricalColumnEDA]
    correlation_matrix: dict[str, dict[str, float | None]]
    correlation_message: str | None
    data_quality: DatasetEDAQualityResponse
    insights: list[DatasetEDAInsight]


@router.get("", response_model=DatasetListResponse)
def list_datasets(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: UserPublic = Depends(get_current_user),
    database: Database = Depends(get_database),
) -> DatasetListResponse:
    """
    List all datasets owned by the authenticated user.

    Returns datasets sorted by creation date (newest first) with pagination support.
    """
    # Validate pagination to prevent excessive offset
    offset = (page - 1) * page_size
    max_offset = 10000  # Reasonable limit to prevent performance issues
    if offset > max_offset:
        raise HTTPException(
            status_code=422,
            detail="Invalid pagination parameters.",
        )

    collection = database[DATASETS_COLLECTION]
    query = {"user_id": current_user.id}

    try:
        # Get total count for pagination
        total = collection.count_documents(query)

        # Fetch datasets sorted by created_at descending (newest first)
        cursor = collection.find(query).sort("created_at", -1).skip(offset).limit(page_size)
        documents = list(cursor)

        # Map database documents to response format
        items = []
        for doc in documents:
            items.append(
                DatasetSummary(
                    upload_id=doc["dataset_id"],  # Expose as upload_id for API consistency
                    filename=doc["original_filename"],
                    file_type=doc["file_type"],
                    size_bytes=doc["file_size"],
                    created_at=doc["created_at"].isoformat(),
                )
            )

        return DatasetListResponse(
            items=items,
            page=page,
            page_size=page_size,
            total=total,
        )
    except PyMongoError:
        logger.exception("Failed to list datasets.")
        raise HTTPException(
            status_code=503,
            detail="Database is temporarily unavailable.",
        ) from None


@router.post(
    "/upload",
    status_code=201,
    response_model=DatasetUploadResponse,
)
async def upload_dataset(
    file: UploadFile = File(...),
    current_user: UserPublic = Depends(get_current_user),
    database: Database = Depends(get_database),
) -> DatasetUploadResponse:
    try:
        result = await store_uploaded_dataset(file)
        dataset = DatasetDocument(
            dataset_id=str(result["upload_id"]),
            user_id=current_user.id,
            original_filename=str(result["filename"]),
            stored_filename=(
                f"{result['upload_id']}.{result['file_type']}"
            ),
            file_type=str(result["file_type"]),
            file_size=int(result["size_bytes"]),
        )
        try:
            database[DATASETS_COLLECTION].insert_one(
                dataset.to_mongo_document()
            )
        except PyMongoError:
            try:
                cleanup_uploaded_dataset(dataset.dataset_id, dataset.file_type)
            except Exception:
                logger.error("Dataset upload cleanup failed.")
                raise HTTPException(
                    status_code=500,
                    detail="Unable to store uploaded file.",
                ) from None
            raise HTTPException(
                status_code=503,
                detail="Database is temporarily unavailable.",
            ) from None
        except Exception:
            try:
                cleanup_uploaded_dataset(dataset.dataset_id, dataset.file_type)
            except Exception:
                logger.error("Dataset upload cleanup failed.")
                raise HTTPException(
                    status_code=500,
                    detail="Unable to store uploaded file.",
                ) from None
            logger.error("Dataset metadata could not be saved.")
            raise HTTPException(
                status_code=500,
                detail="Unable to store uploaded file.",
            ) from None
    except UploadValidationError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail=error.message,
        ) from error
    except HTTPException:
        raise
    except Exception:
        logger.exception("Dataset upload failed.")
        raise HTTPException(
            status_code=500,
            detail="Unable to store uploaded file.",
        ) from None

    return DatasetUploadResponse(**result)


@router.get("/{upload_id}/profile", response_model=DatasetProfileResponse)
def dataset_profile(
    dataset: DatasetDocument = Depends(get_owned_dataset),
) -> DatasetProfileResponse:
    try:
        result = profile_uploaded_dataset(dataset)
    except UploadValidationError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail=error.message,
        ) from error
    except DatasetProcessingError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail=error.message,
        ) from error
    except Exception:
        logger.exception("Dataset profiling failed.")
        raise HTTPException(
            status_code=500,
            detail="Unable to process uploaded dataset.",
        ) from None

    return DatasetProfileResponse(**result)


@router.get("/{upload_id}/eda", response_model=DatasetEDAResponse)
def dataset_eda(
    dataset: DatasetDocument = Depends(get_owned_dataset),
) -> DatasetEDAResponse:
    try:
        result = generate_dataset_eda(dataset)
    except UploadValidationError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail=error.message,
        ) from error
    except DatasetProcessingError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail=error.message,
        ) from error
    except Exception:
        logger.exception("Dataset EDA generation failed.")
        raise HTTPException(
            status_code=500,
            detail="Unable to generate dataset EDA.",
        ) from None

    return DatasetEDAResponse(**result)


@router.delete("/{upload_id}", status_code=204)
def delete_dataset(
    dataset: DatasetDocument = Depends(get_owned_dataset),
    database: Database = Depends(get_database),
) -> Response:
    try:
        quarantined = quarantine_dataset_file(dataset)
    except UploadValidationError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail=error.message,
        ) from None
    except OSError:
        logger.error("Dataset deletion could not move the stored file.")
        raise HTTPException(
            status_code=500,
            detail="Dataset deletion could not be completed.",
        ) from None

    collection = database[DATASETS_COLLECTION]
    query = {
        "dataset_id": dataset.dataset_id,
        "user_id": dataset.user_id,
    }
    try:
        result = collection.delete_one(query)
    except PyMongoError:
        try:
            restore_quarantined_dataset_file(quarantined)
        except OSError:
            logger.error("Dataset deletion rollback could not restore the file.")
            raise HTTPException(
                status_code=500,
                detail="Dataset deletion could not be completed.",
            ) from None
        raise HTTPException(
            status_code=503,
            detail="Database is temporarily unavailable.",
        ) from None

    if result.deleted_count != 1:
        try:
            restore_quarantined_dataset_file(quarantined)
        except OSError:
            logger.error("Dataset deletion rollback could not restore the file.")
            raise HTTPException(
                status_code=500,
                detail="Dataset deletion could not be completed.",
            ) from None
        raise HTTPException(
            status_code=404,
            detail="Uploaded dataset was not found.",
        )

    try:
        purge_quarantined_dataset_file(quarantined)
    except OSError:
        restoration_failed = False
        try:
            restore_quarantined_dataset_file(quarantined)
        except OSError:
            restoration_failed = True
        try:
            collection.insert_one(dataset.to_mongo_document())
        except PyMongoError:
            restoration_failed = True
        if restoration_failed:
            logger.error("Dataset deletion rollback was incomplete.")
        raise HTTPException(
            status_code=500,
            detail="Dataset deletion could not be completed.",
        ) from None

    return Response(status_code=204)
