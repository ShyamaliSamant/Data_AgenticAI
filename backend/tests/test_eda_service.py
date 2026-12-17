import json

import numpy as np
import pandas as pd

from app.services.eda_service import (
    analyze_categorical_column,
    analyze_dataset,
    analyze_numeric_column,
    calculate_correlation_matrix,
)


def test_numeric_statistics_are_calculated_correctly() -> None:
    statistics = analyze_numeric_column(
        pd.Series([1, 2, 3, 4, 5], dtype="int64"),
        missing_count=0,
    )

    assert statistics["count"] == 5
    assert statistics["mean"] == 3.0
    assert statistics["median"] == 3.0
    assert statistics["mode"] == 1
    assert statistics["standard_deviation"] == np.std([1, 2, 3, 4, 5], ddof=1)
    assert statistics["variance"] == 2.5
    assert statistics["minimum"] == 1.0
    assert statistics["maximum"] == 5.0
    assert statistics["percentiles"] == {"25": 2.0, "50": 3.0, "75": 4.0}
    assert statistics["skewness"] == 0.0


def test_categorical_frequency_counts_and_missing_values() -> None:
    statistics = analyze_categorical_column(
        pd.Series(["red", "red", "red", "blue", None], dtype="str"),
        missing_count=1,
    )

    assert statistics == {
        "count": 4,
        "unique_count": 2,
        "most_frequent_value": "red",
        "most_frequent_count": 3,
        "top_categories": [
            {"value": "red", "count": 3},
            {"value": "blue", "count": 1},
        ],
        "missing_count": 1,
    }


def test_missing_duplicates_completeness_and_imbalance_insights() -> None:
    dataset = pd.DataFrame(
        {
            "amount": [1.0, 1.0, np.nan, 2.0],
            "group": ["A", "A", "A", "A"],
        }
    )

    result = analyze_dataset("id", "sample.csv", "csv", dataset)

    assert result["data_quality"] == {
        "total_missing_values": 1,
        "duplicate_rows": 1,
        "duplicate_percentage": 25.0,
        "completeness_percentage": 87.5,
    }
    insight_types = [insight["type"] for insight in result["insights"]]
    assert "missing_values" in insight_types
    assert "duplicate_rows" in insight_types
    assert "categorical_imbalance" in insight_types


def test_correlation_matrix_and_high_correlation_insight() -> None:
    dataset = pd.DataFrame(
        {
            "x": [1.0, 2.0, 3.0, 4.0],
            "y": [2.0, 4.0, 6.0, 8.0],
            "constant": [7.0, 7.0, 7.0, 7.0],
        }
    )
    matrix, message = calculate_correlation_matrix(dataset, ["x", "y", "constant"])

    result = analyze_dataset("id", "sample.csv", "csv", dataset)
    high_correlation = [
        insight
        for insight in result["insights"]
        if insight["type"] == "high_correlation"
    ]

    assert message is None
    assert matrix["x"]["y"] == 1.0
    assert list(matrix) == ["x", "y"]
    assert len(high_correlation) == 1
    assert high_correlation[0]["related_columns"] == ["x", "y"]
    assert "does not imply causation" in high_correlation[0]["description"]


def test_constant_and_empty_numeric_columns_are_safe() -> None:
    constant = analyze_numeric_column(pd.Series([5, 5, 5], dtype="int64"), 0)
    empty = analyze_numeric_column(pd.Series([], dtype="float64"), 0)
    result = analyze_dataset(
        "id",
        "constant.csv",
        "csv",
        pd.DataFrame(
            {
                "constant": pd.Series([5, 5, 5], dtype="int64"),
                "empty": pd.Series([np.nan, np.nan], dtype="float64"),
            }
        ),
    )

    assert constant["variance"] == 0.0
    assert constant["skewness"] is None
    assert empty["count"] == 0
    assert empty["mean"] is None
    assert empty["mode"] is None
    assert result["correlation_matrix"] == {}
    assert result["correlation_message"]
    assert any(insight["type"] == "zero_variance" for insight in result["insights"])


def test_infinities_are_excluded_from_statistics_and_json_safe() -> None:
    dataset = pd.DataFrame(
        {
            "value": [1.0, np.inf, -np.inf, np.nan],
            "label": ["finite", "positive", "negative", None],
        }
    )

    result = analyze_dataset("id", "infinite.csv", "csv", dataset)
    serialized = json.dumps(result, allow_nan=False)

    assert result["numeric_analysis"]["value"]["count"] == 1
    assert result["numeric_analysis"]["value"]["infinite_count"] == 2
    assert result["numeric_analysis"]["value"]["missing_count"] == 1
    assert json.loads(serialized)["numeric_analysis"]["value"]["mean"] == 1.0


def test_categorical_only_and_empty_categorical_datasets() -> None:
    categorical = analyze_dataset(
        "id",
        "categories.csv",
        "csv",
        pd.DataFrame({"team": pd.Series(["red", "blue"], dtype="str")}),
    )
    empty = analyze_categorical_column(pd.Series([], dtype="str"), missing_count=0)

    assert categorical["numeric_analysis"] == {}
    assert categorical["categorical_analysis"]["team"]["unique_count"] == 2
    assert categorical["correlation_matrix"] == {}
    assert categorical["correlation_message"]
    assert empty == {
        "count": 0,
        "unique_count": 0,
        "most_frequent_value": None,
        "most_frequent_count": 0,
        "top_categories": [],
        "missing_count": 0,
    }


def test_numeric_only_and_mixed_datetime_overview() -> None:
    numeric_only = analyze_dataset(
        "id",
        "numbers.csv",
        "csv",
        pd.DataFrame({"left": [1, 2, 3], "right": [4, 5, 6]}),
    )
    mixed = analyze_dataset(
        "id",
        "mixed.xlsx",
        "xlsx",
        pd.DataFrame(
            {
                "created": pd.date_range("2026-01-01", periods=2),
                "score": [10, 20],
                "team": ["red", "blue"],
            }
        ),
    )

    assert numeric_only["overview"]["numeric_columns"] == 2
    assert numeric_only["overview"]["categorical_columns"] == 0
    assert len(numeric_only["correlation_matrix"]) == 2
    assert mixed["overview"]["numeric_columns"] == 1
    assert mixed["overview"]["categorical_columns"] == 1
    assert mixed["overview"]["datetime_columns"] == 1
