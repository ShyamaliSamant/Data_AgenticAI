from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat

ContextScalar = str | int | FiniteFloat | bool | None
ColumnSemanticType = Literal[
    "numeric",
    "categorical",
    "datetime",
    "boolean",
]


class ContextSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


class NumericStatistics(ContextSchema):
    count: int = Field(ge=0)
    mean: float | None = Field(default=None, allow_inf_nan=False)
    median: float | None = Field(default=None, allow_inf_nan=False)
    mode: ContextScalar = None
    standard_deviation: float | None = Field(default=None, allow_inf_nan=False)
    variance: float | None = Field(default=None, allow_inf_nan=False)
    minimum: float | None = Field(default=None, allow_inf_nan=False)
    maximum: float | None = Field(default=None, allow_inf_nan=False)
    percentiles: dict[str, float | None]
    skewness: float | None = Field(default=None, allow_inf_nan=False)
    missing_count: int = Field(ge=0)
    infinite_count: int = Field(ge=0)


class CategoryFrequency(ContextSchema):
    value: ContextScalar
    count: int = Field(ge=0)


class CategoricalSummary(ContextSchema):
    count: int = Field(ge=0)
    unique_count: int = Field(ge=0)
    most_frequent_value: ContextScalar
    most_frequent_count: int = Field(ge=0)
    top_categories: list[CategoryFrequency]


class ContextColumn(ContextSchema):
    name: str = Field(min_length=1, max_length=256)
    data_type: str = Field(min_length=1, max_length=64)
    semantic_type: ColumnSemanticType
    missing_count: int = Field(ge=0)
    missing_percentage: float = Field(ge=0, le=100, allow_inf_nan=False)
    unique_count: int = Field(ge=0)
    numeric_statistics: NumericStatistics | None = None
    categorical_summary: CategoricalSummary | None = None


class ContextQuality(ContextSchema):
    analyzed_column_count: int = Field(ge=0)
    total_missing_values: int = Field(ge=0)
    duplicate_rows: int = Field(ge=0)
    duplicate_percentage: float = Field(ge=0, le=100, allow_inf_nan=False)
    completeness_percentage: float = Field(ge=0, le=100, allow_inf_nan=False)


class ContextInsight(ContextSchema):
    type: str = Field(min_length=1, max_length=64)
    severity: str = Field(min_length=1, max_length=32)
    title: str = Field(max_length=256)
    description: str = Field(max_length=512)
    related_columns: list[str]


class CorrelationPair(ContextSchema):
    left_column: str = Field(min_length=1, max_length=256)
    right_column: str = Field(min_length=1, max_length=256)
    coefficient: float = Field(ge=-1, le=1, allow_inf_nan=False)


class ContextBudgetMetadata(ContextSchema):
    max_context_characters: int = Field(gt=0)
    max_estimated_tokens: int = Field(gt=0)
    serialized_characters: int = Field(ge=0)
    estimated_tokens: int = Field(ge=0)
    token_estimation: Literal["ceil(characters/4)"] = "ceil(characters/4)"
    sensitive_columns_omitted: int = Field(default=0, ge=0)
    columns_omitted: int = Field(default=0, ge=0)
    sample_rows_omitted: int = Field(default=0, ge=0)
    insights_omitted: int = Field(default=0, ge=0)
    correlations_omitted: int = Field(default=0, ge=0)
    column_names_truncated: int = Field(default=0, ge=0)
    cell_values_truncated: int = Field(default=0, ge=0)
    unsupported_values_omitted: int = Field(default=0, ge=0)
    non_finite_values_normalized: int = Field(default=0, ge=0)


class DatasetContext(ContextSchema):
    dataset_id: UUID
    row_count: int = Field(ge=0)
    column_count: int = Field(ge=0)
    columns: list[ContextColumn]
    quality: ContextQuality
    insights: list[ContextInsight]
    correlations: list[CorrelationPair]
    sample_rows: list[dict[str, ContextScalar]]
    dataset_content_is_untrusted: Literal[True] = True
    budget: ContextBudgetMetadata
