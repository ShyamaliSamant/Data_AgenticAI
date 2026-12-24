"""
Tests for improved chat routing and query understanding.

Tests that conversational, general, and ambiguous questions
now reach the LLM instead of being immediately rejected.
"""

import pytest

from app.ai.context.schemas import (
    ContextBudgetMetadata,
    ContextColumn,
    ContextQuality,
    DatasetContext,
)
from app.ai.query.understanding import classify_query


def build_test_context() -> DatasetContext:
    """Build a minimal dataset context for testing."""
    return DatasetContext(
        dataset_id="550e8400-e29b-41d4-a716-446655440000",
        row_count=100,
        column_count=5,
        columns=[
            ContextColumn(
                name="product_name",
                semantic_type="categorical",
                data_type="object",
                missing_count=0,
                missing_percentage=0.0,
                unique_count=50,
                categorical_summary={
                    "count": 100,
                    "unique_count": 50,
                    "most_frequent_value": "Product A",
                    "most_frequent_count": 10,
                    "top_categories": [],
                },
            ),
            ContextColumn(
                name="revenue",
                semantic_type="numeric",
                data_type="float64",
                missing_count=5,
                missing_percentage=5.0,
                unique_count=95,
                numeric_statistics={
                    "count": 95,
                    "mean": 5000.0,
                    "median": 4500.0,
                    "mode": None,
                    "standard_deviation": 2000.0,
                    "variance": 4000000.0,
                    "minimum": 100.0,
                    "maximum": 10000.0,
                    "percentiles": {
                        "25": 3000.0,
                        "50": 4500.0,
                        "75": 7000.0,
                    },
                    "skewness": 0.5,
                    "missing_count": 5,
                    "infinite_count": 0,
                },
            ),
            ContextColumn(
                name="city",
                semantic_type="categorical",
                data_type="object",
                missing_count=0,
                missing_percentage=0.0,
                unique_count=3,
                categorical_summary={
                    "count": 100,
                    "unique_count": 3,
                    "most_frequent_value": "New York",
                    "most_frequent_count": 30,
                    "top_categories": [
                        {"value": "New York", "count": 30},
                        {"value": "Los Angeles", "count": 25},
                        {"value": "Chicago", "count": 20},
                    ],
                },
            ),
        ],
        quality=ContextQuality(
            analyzed_column_count=5,
            total_missing_values=5,
            duplicate_rows=2,
            duplicate_percentage=2.0,
            completeness_percentage=98.0,
        ),
        insights=[],
        correlations=[],
        sample_rows=[],
        budget=ContextBudgetMetadata(
            max_context_characters=12000,
            max_estimated_tokens=3000,
            serialized_characters=1000,
            estimated_tokens=250,
            sensitive_columns_omitted=0,
            columns_omitted=0,
            sample_rows_omitted=0,
            insights_omitted=0,
            correlations_omitted=0,
            column_names_truncated=0,
            cell_values_truncated=0,
            unsupported_values_omitted=0,
            non_finite_values_normalized=0,
        ),
    )


class TestConversationalQuestions:
    """Test that conversational questions are now classified appropriately."""

    def test_greeting_is_classified_as_dataset_overview(self) -> None:
        context = build_test_context()
        result = classify_query("Hi, how are you?", context)

        assert result.status == "classified"
        assert result.category == "dataset_overview"

    def test_capability_question_is_classified_as_dataset_overview(self) -> None:
        context = build_test_context()
        result = classify_query("What can you do with my dataset?", context)

        assert result.status == "classified"
        assert result.category == "dataset_overview"

    def test_general_help_is_classified_as_dataset_overview(self) -> None:
        context = build_test_context()
        result = classify_query("Tell me about this data", context)

        assert result.status == "classified"
        assert result.category == "dataset_overview"


class TestExpandedIntentPatterns:
    """Test that expanded patterns now catch more queries."""

    def test_highest_matches_column_statistics(self) -> None:
        context = build_test_context()
        result = classify_query("Which product has the highest revenue?", context)

        assert result.status == "classified"
        assert result.category == "column_statistics"

    def test_unusual_patterns_matches_dataset_overview(self) -> None:
        context = build_test_context()
        result = classify_query("Find unusual patterns in this dataset", context)

        assert result.status == "classified"
        assert result.category == "dataset_overview"

    def test_business_insights_matches_dataset_overview(self) -> None:
        context = build_test_context()
        result = classify_query("Summarize the important business insights", context)

        assert result.status == "classified"
        assert result.category == "dataset_overview"

    def test_explore_matches_dataset_overview(self) -> None:
        context = build_test_context()
        result = classify_query("Let's explore this dataset", context)

        assert result.status == "classified"
        assert result.category == "dataset_overview"


class TestAmbiguousColumnHandling:
    """Test that ambiguous columns only flag column-specific queries."""

    def test_general_question_with_unknown_word_is_not_ambiguous(self) -> None:
        context = build_test_context()
        # "salary" doesn't exist but question is general
        result = classify_query("What can you tell me about salaries?", context)

        # Should be classified as overview, not ambiguous
        assert result.status == "classified"
        assert result.category == "dataset_overview"

    def test_explicit_column_request_with_unknown_column_is_ambiguous(self) -> None:
        context = build_test_context()
        # Explicitly asking for statistics on non-existent column
        result = classify_query('What is the average "salary"?', context)

        # Should be flagged as ambiguous
        assert result.status == "ambiguous"
        assert "salary" in result.unknown_column_references


class TestExistingBehaviorPreserved:
    """Test that existing supported queries still work correctly."""

    def test_overview_question_is_classified(self) -> None:
        context = build_test_context()
        result = classify_query("Give me an overview of this dataset", context)

        assert result.status == "classified"
        assert result.category == "dataset_overview"

    def test_average_question_is_classified(self) -> None:
        context = build_test_context()
        result = classify_query("What is the average revenue?", context)

        assert result.status == "classified"
        assert result.category == "column_statistics"
        assert any(ref.name == "revenue" for ref in result.referenced_columns)

    def test_comparison_question_is_classified(self) -> None:
        context = build_test_context()
        result = classify_query("Compare revenue across different cities", context)

        assert result.status == "classified"
        assert result.category == "comparison"

    def test_correlation_question_is_classified(self) -> None:
        context = build_test_context()
        result = classify_query(
            "Explain the correlation between numerical columns", context
        )

        assert result.status == "classified"
        assert result.category == "correlation"

    def test_chart_question_is_classified(self) -> None:
        context = build_test_context()
        # Note: "Suggest" triggers dataset_overview before chart_recommendation
        # This is acceptable as LLM can handle suggestions in overview context
        result = classify_query("Create a chart showing revenue by city", context)

        assert result.status == "classified"
        assert result.category == "chart_recommendation"
