import logging
from typing import Any

from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel

from app.services.dataset_processor import (
    DatasetProcessingError,
    profile_uploaded_dataset,
)
from app.services.eda_service import generate_dataset_eda
from app.services.upload_storage import UploadValidationError, store_uploaded_dataset

logger = logging.getLogger(__name__)
router = APIRouter()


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


@router.post(
    "/upload",
    status_code=201,
    response_model=DatasetUploadResponse,
)
async def upload_dataset(file: UploadFile = File(...)) -> DatasetUploadResponse:
    try:
        result = await store_uploaded_dataset(file)
    except UploadValidationError as error:
        raise HTTPException(
            status_code=error.status_code,
            detail=error.message,
        ) from error
    except Exception:
        logger.exception("Dataset upload failed.")
        raise HTTPException(
            status_code=500,
            detail="Unable to store uploaded file.",
        ) from None

    return DatasetUploadResponse(**result)


@router.get("/{upload_id}/profile", response_model=DatasetProfileResponse)
def dataset_profile(upload_id: str) -> DatasetProfileResponse:
    try:
        result = profile_uploaded_dataset(upload_id)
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
def dataset_eda(upload_id: str) -> DatasetEDAResponse:
    try:
        result = generate_dataset_eda(upload_id)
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
