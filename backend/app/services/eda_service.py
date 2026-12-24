import math
from typing import Any

import numpy as np
import pandas as pd

from app.models.dataset import DatasetDocument
from app.services.dataset_processor import (
    build_dataset_profile,
    json_safe_value,
    load_uploaded_dataset,
    make_unique_column_names,
)

TOP_CATEGORY_LIMIT = 10
HIGH_CORRELATION_THRESHOLD = 0.8
CATEGORICAL_IMBALANCE_THRESHOLD = 0.8
SKEWNESS_THRESHOLD = 1.0
MAX_CORRELATION_COLUMNS = 200


def _finite_number(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError, OverflowError):
        return None
    return number if math.isfinite(number) else None


def _finite_numeric_values(series: pd.Series) -> pd.Series:
    numeric = pd.to_numeric(series, errors="coerce")
    return numeric.replace([np.inf, -np.inf], np.nan).dropna()


def analyze_numeric_column(
    series: pd.Series,
    missing_count: int,
) -> dict[str, Any]:
    numeric_values = _finite_numeric_values(series)
    count = int(numeric_values.count())
    infinite_count = int(np.isinf(pd.to_numeric(series, errors="coerce")).sum())

    if count == 0:
        return {
            "count": 0,
            "mean": None,
            "median": None,
            "mode": None,
            "standard_deviation": None,
            "variance": None,
            "minimum": None,
            "maximum": None,
            "percentiles": {"25": None, "50": None, "75": None},
            "skewness": None,
            "missing_count": missing_count,
            "infinite_count": infinite_count,
        }

    modes = numeric_values.mode(dropna=True)
    is_constant = numeric_values.nunique(dropna=True) == 1
    standard_deviation = numeric_values.std(ddof=1) if count >= 2 else None
    variance = numeric_values.var(ddof=1) if count >= 2 else None
    skewness = (
        numeric_values.skew()
        if count >= 3 and not is_constant
        else None
    )

    return {
        "count": count,
        "mean": _finite_number(numeric_values.mean()),
        "median": _finite_number(numeric_values.median()),
        "mode": json_safe_value(modes.iloc[0]) if not modes.empty else None,
        "standard_deviation": _finite_number(standard_deviation),
        "variance": _finite_number(variance),
        "minimum": _finite_number(numeric_values.min()),
        "maximum": _finite_number(numeric_values.max()),
        "percentiles": {
            "25": _finite_number(numeric_values.quantile(0.25)),
            "50": _finite_number(numeric_values.quantile(0.5)),
            "75": _finite_number(numeric_values.quantile(0.75)),
        },
        "skewness": _finite_number(skewness),
        "missing_count": missing_count,
        "infinite_count": infinite_count,
    }


def analyze_categorical_column(
    series: pd.Series,
    missing_count: int,
) -> dict[str, Any]:
    non_null_values = series.dropna()
    frequencies = non_null_values.value_counts(dropna=True).head(TOP_CATEGORY_LIMIT)
    top_categories = [
        {"value": json_safe_value(value), "count": int(count)}
        for value, count in frequencies.items()
    ]

    return {
        "count": int(non_null_values.count()),
        "unique_count": int(non_null_values.nunique(dropna=True)),
        "most_frequent_value": (
            json_safe_value(frequencies.index[0]) if not frequencies.empty else None
        ),
        "most_frequent_count": int(frequencies.iloc[0]) if not frequencies.empty else 0,
        "top_categories": top_categories,
        "missing_count": missing_count,
    }


def calculate_correlation_matrix(
    dataset: pd.DataFrame,
    numeric_columns: list[str],
) -> tuple[dict[str, dict[str, float | None]], str | None]:
    usable_columns: dict[str, pd.Series] = {}
    column_names = make_unique_column_names(dataset.columns)
    for index, name in enumerate(column_names):
        if name not in numeric_columns:
            continue
        values = _finite_numeric_values(dataset.iloc[:, index])
        if values.count() < 2 or values.nunique(dropna=True) < 2:
            continue
        usable_columns[name] = values.astype("float64")

    if len(usable_columns) < 2:
        return (
            {},
            "At least two non-constant numeric columns with finite observations are required.",
        )
    if len(usable_columns) > MAX_CORRELATION_COLUMNS:
        return (
            {},
            f"Correlation analysis is limited to {MAX_CORRELATION_COLUMNS} columns.",
        )

    correlations = pd.DataFrame(usable_columns).corr(method="pearson", min_periods=2)
    matrix: dict[str, dict[str, float | None]] = {}
    for row_name in correlations.index:
        matrix[row_name] = {}
        for column_name in correlations.columns:
            matrix[row_name][column_name] = _finite_number(
                correlations.loc[row_name, column_name]
            )
    return matrix, None


def generate_insights(
    profile: dict[str, Any],
    numeric_analysis: dict[str, dict[str, Any]],
    categorical_analysis: dict[str, dict[str, Any]],
    correlation_matrix: dict[str, dict[str, float | None]],
) -> list[dict[str, Any]]:
    insights: list[dict[str, Any]] = []
    column_profiles = profile["columns"]

    if column_profiles:
        most_missing = max(
            column_profiles,
            key=lambda column: column["missing_percentage"],
        )
        if most_missing["missing_count"] > 0:
            percentage = most_missing["missing_percentage"]
            severity = "high" if percentage >= 50 else "warning" if percentage >= 20 else "info"
            insights.append(
                {
                    "type": "missing_values",
                    "severity": severity,
                    "title": f"Missing values in {most_missing['name']}",
                    "description": (
                        f"{most_missing['missing_count']} of {profile['shape']['rows']} "
                        f"rows ({percentage:.2f}%) are missing in this column."
                    ),
                    "related_columns": [most_missing["name"]],
                }
            )

    duplicate_rows = profile["quality"]["duplicate_rows"]
    if duplicate_rows:
        insights.append(
            {
                "type": "duplicate_rows",
                "severity": "warning",
                "title": "Duplicate rows detected",
                "description": f"{duplicate_rows} duplicate rows were found.",
                "related_columns": [],
            }
        )

    for name, statistics in numeric_analysis.items():
        if statistics["count"] >= 2 and statistics["variance"] == 0:
            insights.append(
                {
                    "type": "zero_variance",
                    "severity": "info",
                    "title": f"{name} is constant",
                    "description": f"{name} has the same finite value in every observed row.",
                    "related_columns": [name],
                }
            )
        skewness = statistics["skewness"]
        if skewness is not None and abs(skewness) >= SKEWNESS_THRESHOLD:
            insights.append(
                {
                    "type": "skewed_distribution",
                    "severity": "info",
                    "title": f"{name} has a skewed distribution",
                    "description": (
                        f"The calculated skewness for {name} is {skewness:.2f}."
                    ),
                    "related_columns": [name],
                }
            )

    for name, statistics in categorical_analysis.items():
        count = statistics["count"]
        frequent_count = statistics["most_frequent_count"]
        if (
            count > 1
            and frequent_count > 1
            and frequent_count / count >= CATEGORICAL_IMBALANCE_THRESHOLD
        ):
            percentage = frequent_count / count * 100
            insights.append(
                {
                    "type": "categorical_imbalance",
                    "severity": "warning",
                    "title": f"{name} is highly imbalanced",
                    "description": (
                        f"The most frequent value occurs {frequent_count} times "
                        f"({percentage:.2f}% of non-missing values)."
                    ),
                    "related_columns": [name],
                }
            )

    correlated_pairs = []
    for left_index, left_name in enumerate(correlation_matrix):
        for right_name in list(correlation_matrix)[left_index + 1 :]:
            coefficient = correlation_matrix[left_name].get(right_name)
            if coefficient is not None and abs(coefficient) >= HIGH_CORRELATION_THRESHOLD:
                correlated_pairs.append((left_name, right_name, coefficient))

    for left_name, right_name, coefficient in correlated_pairs:
        direction = "positive" if coefficient > 0 else "negative"
        insights.append(
            {
                "type": "high_correlation",
                "severity": "warning",
                "title": f"Strong {direction} correlation detected",
                "description": (
                    f"{left_name} and {right_name} have a Pearson correlation of "
                    f"{coefficient:.2f}; correlation does not imply causation."
                ),
                "related_columns": [left_name, right_name],
            }
        )

    return insights


def analyze_dataset(
    upload_id: str,
    filename: str,
    file_type: str,
    dataset: pd.DataFrame,
    *,
    profile: dict[str, Any] | None = None,
) -> dict[str, Any]:
    if profile is None:
        profile = build_dataset_profile(upload_id, filename, file_type, dataset)
    column_names = make_unique_column_names(dataset.columns)
    numeric_analysis: dict[str, dict[str, Any]] = {}
    categorical_analysis: dict[str, dict[str, Any]] = {}
    numeric_columns = []
    categorical_columns = []
    datetime_columns = []

    profile_columns = {
        column["name"]: column
        for column in profile["columns"]
    }
    for index, name in enumerate(column_names):
        series = dataset.iloc[:, index]
        if pd.api.types.is_datetime64_any_dtype(series.dtype):
            datetime_columns.append(name)
        elif (
            pd.api.types.is_numeric_dtype(series.dtype)
            and not pd.api.types.is_bool_dtype(series.dtype)
        ):
            numeric_columns.append(name)
            numeric_analysis[name] = analyze_numeric_column(
                series,
                profile_columns[name]["missing_count"],
            )
        else:
            categorical_columns.append(name)
            categorical_analysis[name] = analyze_categorical_column(
                series,
                profile_columns[name]["missing_count"],
            )

    correlation_matrix, correlation_message = calculate_correlation_matrix(
        dataset,
        numeric_columns,
    )
    total_cells = profile["shape"]["rows"] * profile["shape"]["columns"]
    missing_values = profile["quality"]["total_missing_values"]
    data_quality = {
        **profile["quality"],
        "completeness_percentage": (
            round((total_cells - missing_values) / total_cells * 100, 2)
            if total_cells
            else 100.0
        ),
    }
    overview = {
        "total_rows": profile["shape"]["rows"],
        "total_columns": profile["shape"]["columns"],
        "numeric_columns": len(numeric_columns),
        "categorical_columns": len(categorical_columns),
        "datetime_columns": len(datetime_columns),
        "memory_usage_bytes": int(dataset.memory_usage(index=True, deep=True).sum()),
    }
    insights = generate_insights(
        profile,
        numeric_analysis,
        categorical_analysis,
        correlation_matrix,
    )

    return {
        "upload_id": upload_id,
        "filename": filename,
        "file_type": file_type,
        "overview": overview,
        "numeric_analysis": numeric_analysis,
        "categorical_analysis": categorical_analysis,
        "correlation_matrix": correlation_matrix,
        "correlation_message": correlation_message,
        "data_quality": data_quality,
        "insights": insights,
    }


def generate_dataset_eda(dataset_record: DatasetDocument) -> dict[str, Any]:
    stored_dataset, dataset = load_uploaded_dataset(dataset_record)
    return analyze_dataset(
        upload_id=stored_dataset.upload_id,
        filename=stored_dataset.filename,
        file_type=stored_dataset.file_type,
        dataset=dataset,
    )
