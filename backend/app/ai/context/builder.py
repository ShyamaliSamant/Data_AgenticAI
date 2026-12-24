import math
import re
from typing import Any

import numpy as np
import pandas as pd
from pydantic import BaseModel, ConfigDict, Field
from pymongo.database import Database

from app.ai.context.schemas import (
    CategoryFrequency,
    CategoricalSummary,
    ContextBudgetMetadata,
    ContextColumn,
    ContextInsight,
    ContextQuality,
    ContextScalar,
    CorrelationPair,
    DatasetContext,
    NumericStatistics,
)
from app.api.dependencies.datasets import get_owned_dataset
from app.core.config import Settings, settings
from app.models.dataset import DatasetDocument
from app.models.user import UserPublic
from app.services.dataset_processor import (
    build_dataset_profile,
    json_safe_value,
    load_uploaded_dataset,
    make_unique_column_names,
)
from app.services.eda_service import analyze_dataset

SENSITIVE_NAME_TOKENS = frozenset(
    {
        "password",
        "passwd",
        "pwd",
        "secret",
        "token",
        "authorization",
        "credential",
        "credentials",
        "username",
        "email",
        "phone",
        "telephone",
        "mobile",
        "ssn",
        "passport",
        "address",
        "birth",
        "dob",
        "salary",
        "income",
        "medical",
        "health",
        "diagnosis",
        "cvv",
        "cvc",
    }
)
SENSITIVE_NAME_GROUPS = frozenset(
    {
        ("api", "key"),
        ("access", "key"),
        ("private", "key"),
        ("client", "secret"),
        ("refresh", "token"),
        ("access", "token"),
        ("social", "security"),
        ("credit", "card"),
        ("card", "number"),
        ("date", "birth"),
        ("national", "id"),
        ("tax", "id"),
        ("ip", "address"),
        ("user", "id"),
        ("customer", "id"),
        ("account", "id"),
        ("employee", "id"),
        ("first", "name"),
        ("middle", "name"),
        ("last", "name"),
        ("full", "name"),
        ("given", "name"),
        ("family", "name"),
        ("contact", "name"),
        ("customer", "name"),
        ("bank", "account"),
        ("account", "number"),
        ("routing", "number"),
        ("payment", "card"),
        ("health", "record"),
    }
)


class ContextLimits(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    max_sample_rows: int = Field(default=5, ge=0, le=20)
    max_columns: int = Field(default=50, ge=1, le=100)
    max_cell_characters: int = Field(default=200, ge=8, le=1000)
    max_column_name_characters: int = Field(default=128, ge=8, le=256)
    max_context_characters: int = Field(default=12_000, ge=256, le=50_000)
    max_context_tokens: int = Field(default=3_000, ge=64, le=12_500)
    max_insights: int = Field(default=20, ge=0, le=100)
    max_correlations: int = Field(default=20, ge=0, le=100)

    @classmethod
    def from_settings(cls, config: Settings) -> "ContextLimits":
        return cls(
            max_sample_rows=config.ai_context_max_sample_rows,
            max_columns=config.ai_context_max_columns,
            max_cell_characters=config.ai_context_max_cell_characters,
            max_column_name_characters=(
                config.ai_context_max_column_name_characters
            ),
            max_context_characters=config.ai_context_max_characters,
            max_context_tokens=config.ai_context_max_tokens,
            max_insights=config.ai_context_max_insights,
            max_correlations=config.ai_context_max_correlations,
        )


class DatasetContextBudgetError(Exception):
    pass


def is_sensitive_column_name(name: str) -> bool:
    normalized = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", name).casefold()
    tokens = tuple(re.findall(r"[a-z0-9]+", normalized))
    token_set = set(tokens)
    return bool(
        token_set.intersection(SENSITIVE_NAME_TOKENS)
        or any(group[0] in token_set and group[1] in token_set
               for group in SENSITIVE_NAME_GROUPS)
    )


def _bounded_text(value: str, limit: int) -> tuple[str, bool]:
    if len(value) <= limit:
        return value, False
    return value[: limit - 3] + "...", True


def _context_scalar(
    value: object,
    limits: ContextLimits,
    counters: dict[str, int],
) -> ContextScalar:
    if isinstance(value, (float, np.floating)) and not math.isfinite(float(value)):
        counters["non_finite_values_normalized"] += 1
        return None

    try:
        safe_value = json_safe_value(value)
    except (TypeError, ValueError, OverflowError):
        counters["unsupported_values_omitted"] += 1
        return None

    if safe_value is None:
        return None
    if isinstance(safe_value, str):
        bounded, was_truncated = _bounded_text(
            safe_value,
            limits.max_cell_characters,
        )
        if was_truncated:
            counters["cell_values_truncated"] += 1
        return bounded
    if isinstance(safe_value, bool):
        return safe_value
    if isinstance(safe_value, int):
        return safe_value
    if isinstance(safe_value, float) and math.isfinite(safe_value):
        return safe_value

    counters["unsupported_values_omitted"] += 1
    return None


def _bounded_column_names(
    names: list[str],
    maximum_characters: int,
) -> tuple[list[str], int]:
    bounded_names: list[str] = []
    seen: set[str] = set()
    truncated_count = 0
    for name in names:
        candidate, was_truncated = _bounded_text(name, maximum_characters)
        base_candidate = candidate
        suffix_number = 1
        collided = False
        while candidate.casefold() in seen:
            suffix = f".{suffix_number}"
            candidate = base_candidate[: maximum_characters - len(suffix)] + suffix
            suffix_number += 1
            collided = True
        if was_truncated or collided:
            truncated_count += 1
        seen.add(candidate.casefold())
        bounded_names.append(candidate)
    return bounded_names, truncated_count


def _semantic_type(series: pd.Series) -> str:
    if pd.api.types.is_bool_dtype(series.dtype):
        return "boolean"
    if pd.api.types.is_datetime64_any_dtype(series.dtype):
        return "datetime"
    if pd.api.types.is_numeric_dtype(series.dtype):
        return "numeric"
    return "categorical"


def _numeric_statistics(
    values: dict[str, Any],
    limits: ContextLimits,
    counters: dict[str, int],
) -> NumericStatistics:
    return NumericStatistics(
        count=values["count"],
        mean=values["mean"],
        median=values["median"],
        mode=_context_scalar(values["mode"], limits, counters),
        standard_deviation=values["standard_deviation"],
        variance=values["variance"],
        minimum=values["minimum"],
        maximum=values["maximum"],
        percentiles=values["percentiles"],
        skewness=values["skewness"],
        missing_count=values["missing_count"],
        infinite_count=values["infinite_count"],
    )


def _categorical_summary(
    values: dict[str, Any],
    limits: ContextLimits,
    counters: dict[str, int],
) -> CategoricalSummary:
    return CategoricalSummary(
        count=values["count"],
        unique_count=values["unique_count"],
        most_frequent_value=_context_scalar(
            values["most_frequent_value"],
            limits,
            counters,
        ),
        most_frequent_count=values["most_frequent_count"],
        top_categories=[
            CategoryFrequency(
                value=_context_scalar(item["value"], limits, counters),
                count=item["count"],
            )
            for item in values["top_categories"]
        ],
    )


def _build_context_columns(
    dataset: pd.DataFrame,
    profile: dict[str, Any],
    eda: dict[str, Any],
    limits: ContextLimits,
    counters: dict[str, int],
) -> tuple[list[ContextColumn], list[str], dict[str, str], int, int, int]:
    original_names = make_unique_column_names(dataset.columns)
    eligible_names = [
        name for name in original_names if not is_sensitive_column_name(name)
    ]
    sensitive_count = len(original_names) - len(eligible_names)
    selected_names = eligible_names[: limits.max_columns]
    bounded_names, truncated_names = _bounded_column_names(
        selected_names,
        limits.max_column_name_characters,
    )
    visible_names = dict(zip(selected_names, bounded_names))
    columns: list[ContextColumn] = []
    profile_by_name = {item["name"]: item for item in profile["columns"]}

    for original_name in selected_names:
        index = original_names.index(original_name)
        series = dataset.iloc[:, index]
        profile_column = profile_by_name[original_name]
        semantic_type = _semantic_type(series)
        numeric_values = eda["numeric_analysis"].get(original_name)
        categorical_values = eda["categorical_analysis"].get(original_name)
        columns.append(
            ContextColumn(
                name=visible_names[original_name],
                data_type=str(series.dtype)[:64] or "unknown",
                semantic_type=semantic_type,
                missing_count=profile_column["missing_count"],
                missing_percentage=profile_column["missing_percentage"],
                unique_count=profile_column["unique_count"],
                numeric_statistics=(
                    _numeric_statistics(numeric_values, limits, counters)
                    if semantic_type == "numeric" and numeric_values is not None
                    else None
                ),
                categorical_summary=(
                    _categorical_summary(categorical_values, limits, counters)
                    if categorical_values is not None
                    else None
                ),
            )
        )

    omitted_count = len(eligible_names) - len(selected_names)
    return (
        columns,
        selected_names,
        visible_names,
        sensitive_count,
        omitted_count,
        truncated_names,
    )


def _build_insights(
    eda: dict[str, Any],
    visible_names: dict[str, str],
    limits: ContextLimits,
    counters: dict[str, int],
) -> tuple[list[ContextInsight], int]:
    eligible: list[ContextInsight] = []
    omitted = 0
    for insight in eda["insights"]:
        related_columns = insight["related_columns"]
        if any(name not in visible_names for name in related_columns):
            omitted += 1
            continue
        title, title_truncated = _bounded_text(
            str(insight["title"]),
            min(limits.max_cell_characters, 256),
        )
        description, description_truncated = _bounded_text(
            str(insight["description"]),
            min(limits.max_cell_characters, 512),
        )
        counters["cell_values_truncated"] += int(title_truncated) + int(
            description_truncated
        )
        eligible.append(
            ContextInsight(
                type=str(insight["type"])[:64],
                severity=str(insight["severity"])[:32],
                title=title,
                description=description,
                related_columns=[visible_names[name] for name in related_columns],
            )
        )

    omitted += max(0, len(eligible) - limits.max_insights)
    return eligible[: limits.max_insights], omitted


def _build_correlations(
    eda: dict[str, Any],
    visible_names: dict[str, str],
    limits: ContextLimits,
) -> tuple[list[CorrelationPair], int]:
    correlation_matrix = eda["correlation_matrix"]
    matrix_names = list(correlation_matrix)
    matrix_positions = {
        name: index for index, name in enumerate(matrix_names)
    }
    pairs: list[CorrelationPair] = []
    for left_name in matrix_names:
        row = correlation_matrix[left_name]
        if left_name not in visible_names:
            continue
        for right_name, coefficient in row.items():
            if (
                right_name not in visible_names
                or right_name == left_name
                or coefficient is None
            ):
                continue
            if left_name not in correlation_matrix.get(right_name, {}):
                continue
            if matrix_positions[left_name] >= matrix_positions[right_name]:
                continue
            if not math.isfinite(coefficient):
                continue
            pairs.append(
                CorrelationPair(
                    left_column=visible_names[left_name],
                    right_column=visible_names[right_name],
                    coefficient=coefficient,
                )
            )

    pairs.sort(
        key=lambda pair: (
            -abs(pair.coefficient),
            pair.left_column.casefold(),
            pair.right_column.casefold(),
        )
    )
    omitted = max(0, len(pairs) - limits.max_correlations)
    return pairs[: limits.max_correlations], omitted


def _sample_positions(row_count: int, sample_count: int) -> list[int]:
    if sample_count <= 0 or row_count <= 0:
        return []
    if sample_count == 1:
        return [0]
    return [
        round(index * (row_count - 1) / (sample_count - 1))
        for index in range(sample_count)
    ]


def _build_sample_rows(
    dataset: pd.DataFrame,
    original_names: list[str],
    selected_names: list[str],
    visible_names: dict[str, str],
    limits: ContextLimits,
    include_samples: bool,
    counters: dict[str, int],
) -> tuple[list[dict[str, ContextScalar]], int]:
    candidate_count = min(len(dataset.index), limits.max_sample_rows)
    if not include_samples or not selected_names or candidate_count == 0:
        return [], candidate_count

    selected_indices = [original_names.index(name) for name in selected_names]
    positions = _sample_positions(len(dataset.index), candidate_count)
    sample_rows = []
    for row in dataset.iloc[positions, selected_indices].itertuples(
        index=False,
        name=None,
    ):
        sample_rows.append(
            {
                visible_names[name]: _context_scalar(value, limits, counters)
                for name, value in zip(selected_names, row)
            }
        )
    return sample_rows, 0


def _set_budget(
    context: DatasetContext,
    updates: dict[str, int],
) -> DatasetContext:
    budget = context.budget.model_copy(update=updates)
    return context.model_copy(update={"budget": budget})


def _finalize_size(context: DatasetContext) -> DatasetContext:
    for _ in range(10):
        character_count = len(context.model_dump_json())
        estimated_tokens = (character_count + 3) // 4
        if (
            context.budget.serialized_characters == character_count
            and context.budget.estimated_tokens == estimated_tokens
        ):
            return context
        context = _set_budget(
            context,
            {
                "serialized_characters": character_count,
                "estimated_tokens": estimated_tokens,
            },
        )
    raise DatasetContextBudgetError("Unable to calculate the context size safely.")


def _fit_context_budget(
    context: DatasetContext,
    limits: ContextLimits,
) -> DatasetContext:
    context = _finalize_size(context)
    while (
        context.budget.serialized_characters > limits.max_context_characters
        or context.budget.estimated_tokens > limits.max_context_tokens
    ):
        if context.sample_rows:
            context = context.model_copy(
                update={"sample_rows": context.sample_rows[:-1]}
            )
            context = _set_budget(
                context,
                {
                    "sample_rows_omitted": (
                        context.budget.sample_rows_omitted + 1
                    )
                },
            )
        elif context.correlations:
            context = context.model_copy(
                update={"correlations": context.correlations[:-1]}
            )
            context = _set_budget(
                context,
                {
                    "correlations_omitted": (
                        context.budget.correlations_omitted + 1
                    )
                },
            )
        elif context.insights:
            context = context.model_copy(update={"insights": context.insights[:-1]})
            context = _set_budget(
                context,
                {"insights_omitted": context.budget.insights_omitted + 1},
            )
        elif context.columns:
            removed_column = context.columns[-1].name
            retained_insights = [
                insight
                for insight in context.insights
                if removed_column not in insight.related_columns
            ]
            retained_correlations = [
                pair
                for pair in context.correlations
                if removed_column not in {pair.left_column, pair.right_column}
            ]
            context = context.model_copy(update={"columns": context.columns[:-1]})
            context = _set_budget(
                context,
                {
                    "columns_omitted": context.budget.columns_omitted + 1,
                    "insights_omitted": (
                        context.budget.insights_omitted
                        + len(context.insights)
                        - len(retained_insights)
                    ),
                    "correlations_omitted": (
                        context.budget.correlations_omitted
                        + len(context.correlations)
                        - len(retained_correlations)
                    ),
                },
            )
            context = context.model_copy(
                update={
                    "insights": retained_insights,
                    "correlations": retained_correlations,
                }
            )
        else:
            raise DatasetContextBudgetError(
                "Minimum dataset context exceeds the configured size budget."
            )
        context = _finalize_size(context)
    return context


def build_dataset_context(
    upload_id: str,
    current_user: UserPublic,
    database: Database,
    *,
    limits: ContextLimits | None = None,
    include_samples: bool = False,
) -> DatasetContext:
    dataset_record: DatasetDocument = get_owned_dataset(
        upload_id=upload_id,
        current_user=current_user,
        database=database,
    )
    stored_dataset, dataset = load_uploaded_dataset(dataset_record)
    original_names = make_unique_column_names(dataset.columns)
    safe_indices = [
        index
        for index, name in enumerate(original_names)
        if not is_sensitive_column_name(name)
    ]
    analyzed_dataset = dataset.iloc[:, safe_indices]
    profile = build_dataset_profile(
        upload_id=stored_dataset.upload_id,
        filename=stored_dataset.filename,
        file_type=stored_dataset.file_type,
        dataset=analyzed_dataset,
        include_preview=False,
    )
    eda = analyze_dataset(
        upload_id=stored_dataset.upload_id,
        filename=stored_dataset.filename,
        file_type=stored_dataset.file_type,
        dataset=analyzed_dataset,
        profile=profile,
    )
    context_limits = limits or ContextLimits.from_settings(settings)
    counters = {
        "cell_values_truncated": 0,
        "unsupported_values_omitted": 0,
        "non_finite_values_normalized": 0,
    }
    (
        columns,
        selected_names,
        visible_names,
        sensitive_count,
        columns_omitted,
        column_names_truncated,
    ) = _build_context_columns(
        dataset,
        profile,
        eda,
        context_limits,
        counters,
    )
    original_names = make_unique_column_names(dataset.columns)
    sample_rows, sample_rows_omitted = _build_sample_rows(
        dataset,
        original_names,
        selected_names,
        visible_names,
        context_limits,
        include_samples,
        counters,
    )
    insights, insights_omitted = _build_insights(
        eda,
        visible_names,
        context_limits,
        counters,
    )
    correlations, correlations_omitted = _build_correlations(
        eda,
        visible_names,
        context_limits,
    )
    quality = eda["data_quality"]
    budget = ContextBudgetMetadata(
        max_context_characters=context_limits.max_context_characters,
        max_estimated_tokens=context_limits.max_context_tokens,
        serialized_characters=0,
        estimated_tokens=0,
        sensitive_columns_omitted=sensitive_count,
        columns_omitted=columns_omitted,
        sample_rows_omitted=sample_rows_omitted,
        insights_omitted=insights_omitted,
        correlations_omitted=correlations_omitted,
        column_names_truncated=column_names_truncated,
        cell_values_truncated=counters["cell_values_truncated"],
        unsupported_values_omitted=counters["unsupported_values_omitted"],
        non_finite_values_normalized=counters["non_finite_values_normalized"],
    )
    context = DatasetContext(
        dataset_id=stored_dataset.upload_id,
        row_count=profile["shape"]["rows"],
        column_count=len(dataset.columns),
        columns=columns,
        quality=ContextQuality(
            analyzed_column_count=profile["shape"]["columns"],
            total_missing_values=quality["total_missing_values"],
            duplicate_rows=quality["duplicate_rows"],
            duplicate_percentage=quality["duplicate_percentage"],
            completeness_percentage=quality["completeness_percentage"],
        ),
        insights=insights,
        correlations=correlations,
        sample_rows=sample_rows,
        budget=budget,
    )
    return _fit_context_budget(context, context_limits)
