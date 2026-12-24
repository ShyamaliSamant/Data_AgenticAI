from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

QueryCategory = Literal[
    "dataset_overview",
    "column_statistics",
    "missing_values",
    "duplicate_analysis",
    "correlation",
    "comparison",
    "trend_analysis",
    "chart_recommendation",
    "unsupported_or_ambiguous",
]
QueryStatus = Literal["classified", "ambiguous", "unsupported"]


class QuerySchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ColumnReference(QuerySchema):
    name: str = Field(min_length=1, max_length=256)
    semantic_type: Literal["numeric", "categorical", "datetime", "boolean"]


class QueryClassification(QuerySchema):
    question: str = Field(max_length=4000)
    category: QueryCategory
    status: QueryStatus
    intended_category: QueryCategory | None = None
    referenced_columns: list[ColumnReference]
    ambiguous_column_candidates: list[str]
    unknown_column_references: list[str]
