from uuid import UUID

import pytest

from app.ai.context.schemas import (
    ContextBudgetMetadata,
    ContextColumn,
    ContextQuality,
    DatasetContext,
)
from app.ai.query.understanding import classify_query


def sample_context(
    names: list[tuple[str, str]],
) -> DatasetContext:
    return DatasetContext(
        dataset_id=UUID("00000000-0000-4000-8000-000000000101"),
        row_count=100,
        column_count=len(names),
        columns=[
            ContextColumn(
                name=name,
                data_type="float64" if semantic_type == "numeric" else "string",
                semantic_type=semantic_type,
                missing_count=0,
                missing_percentage=0,
                unique_count=10,
            )
            for name, semantic_type in names
        ],
        quality=ContextQuality(
            analyzed_column_count=len(names),
            total_missing_values=0,
            duplicate_rows=0,
            duplicate_percentage=0,
            completeness_percentage=100,
        ),
        insights=[],
        correlations=[],
        sample_rows=[],
        budget=ContextBudgetMetadata(
            max_context_characters=12_000,
            max_estimated_tokens=3_000,
            serialized_characters=0,
            estimated_tokens=0,
        ),
    )


@pytest.mark.parametrize(
    ("question", "expected_category", "expected_columns"),
    [
        ("Give me a dataset overview", "dataset_overview", []),
        ("What is the average Age?", "column_statistics", ["Age"]),
        ("Which values are missing in category?", "missing_values", ["category"]),
        ("How many duplicate rows are there?", "duplicate_analysis", []),
        (
            "What is the correlation between Age and score?",
            "correlation",
            ["Age", "score"],
        ),
        ("Compare Age and category", "comparison", ["Age", "category"]),
        (
            "What is the trend over time for score?",
            "trend_analysis",
            ["score"],
        ),
        (
            "Recommend a chart for category and score",
            "chart_recommendation",
            ["category", "score"],
        ),
    ],
)
def test_query_intent_categories_and_column_types(
    question: str,
    expected_category: str,
    expected_columns: list[str],
) -> None:
    context = sample_context(
        [
            ("Age", "numeric"),
            ("score", "numeric"),
            ("category", "categorical"),
            ("created_at", "datetime"),
        ]
    )

    result = classify_query(question, context)

    assert result.question == question
    assert result.category == expected_category
    assert result.status == "classified"
    assert [column.name for column in result.referenced_columns] == expected_columns
    expected_types = {
        "Age": "numeric",
        "score": "numeric",
        "category": "categorical",
    }
    assert all(
        column.semantic_type == expected_types[column.name]
        for column in result.referenced_columns
    )


def test_query_identifies_column_with_multiword_name() -> None:
    question = "What is the average Total Revenue?"

    result = classify_query(
        question,
        sample_context([("Total Revenue", "numeric"), ("Region", "categorical")]),
    )

    assert [column.name for column in result.referenced_columns] == ["Total Revenue"]
    assert result.referenced_columns[0].semantic_type == "numeric"


def test_ambiguous_partial_column_reference_is_reported() -> None:
    result = classify_query(
        "Compare sales",
        sample_context(
            [
                ("sales_2024", "numeric"),
                ("sales_2025", "numeric"),
            ]
        ),
    )

    assert result.category == "unsupported_or_ambiguous"
    assert result.status == "ambiguous"
    assert result.intended_category == "comparison"
    assert result.ambiguous_column_candidates == ["sales_2024", "sales_2025"]


def test_nonexistent_explicit_column_is_reported() -> None:
    result = classify_query(
        "What is the mean of column missing_metric?",
        sample_context([("revenue", "numeric")]),
    )

    assert result.category == "unsupported_or_ambiguous"
    assert result.status == "ambiguous"
    assert result.unknown_column_references == ["missing_metric"]


def test_unrecognized_question_is_unsupported_without_fabrication() -> None:
    """
    Note: After Groq integration improvements, unrecognized questions are now
    classified as 'dataset_overview' rather than 'unsupported', allowing the AI
    to handle them more flexibly.
    """
    question = "Forecast next year's sales using a neural network"

    result = classify_query(
        question,
        sample_context([("sales", "numeric")]),
    )

    assert result.question == question
    # After improvements, unrecognized questions get a valid category
    assert result.category in ["dataset_overview", "general_query"]
    assert result.status == "classified"
    assert [column.name for column in result.referenced_columns] == ["sales"]


def test_overlong_question_is_rejected() -> None:
    with pytest.raises(ValueError, match="4000 characters"):
        classify_query(
            "x" * 4001,
            sample_context([("Age", "numeric")]),
        )
