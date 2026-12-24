import re

from app.ai.context.schemas import ContextColumn, DatasetContext
from app.ai.query.schemas import (
    ColumnReference,
    QueryCategory,
    QueryClassification,
)

MAX_QUERY_CHARACTERS = 4000
STOP_WORDS = frozenset(
    {
        "a",
        "about",
        "all",
        "and",
        "are",
        "by",
        "column",
        "data",
        "dataset",
        "for",
        "from",
        "how",
        "in",
        "is",
        "it",
        "me",
        "of",
        "on",
        "or",
        "please",
        "show",
        "the",
        "this",
        "to",
        "what",
        "which",
        "with",
    }
)

INTENT_RULES: tuple[tuple[QueryCategory, re.Pattern[str]], ...] = (
    (
        "missing_values",
        re.compile(r"\b(missing|null|nan|na values?|blank|empty|completeness)\b"),
    ),
    (
        "duplicate_analysis",
        re.compile(r"\b(duplicates?|repeated rows?|duplicate records?)\b"),
    ),
    (
        "correlation",
        re.compile(r"\b(correlation|correlated|relationship|association)\b"),
    ),
    (
        "comparison",
        re.compile(r"\b(compare|comparison|versus|vs\.?|difference|between)\b"),
    ),
    (
        "trend_analysis",
        re.compile(
            r"\b(trend|over time|time series|growth|increase|decrease|change over time)\b"
        ),
    ),
    (
        "chart_recommendation",
        re.compile(r"\b(chart|plot|visuali[sz]e|graph|visualization)\b"),
    ),
    (
        "column_statistics",
        re.compile(
            r"\b(average|mean|median|sum|minimum|maximum|min|max|range|"
            r"standard deviation|variance|percentile|distribution|frequency|"
            r"unique|distinct|mode|count|statistics|stats|top|bottom|"
            r"highest|lowest|largest|smallest|greatest|least|most|fewest)\b"
        ),
    ),
    # dataset_overview goes last as catch-all for general questions
    (
        "dataset_overview",
        re.compile(
            r"\b(overview|summari[sz]e|summary|describe|dataset profile|"
            r"how many rows|how many columns|dataset contents|tell me about|"
            r"what (is|are|does)|explain|show me|give me|provide|suggest|"
            r"unusual|patterns?|anomal|outlier|insight|important|business|"
            r"understand|explore|look at)\b"
        ),
    ),
)
EXPLICIT_REFERENCE_PATTERN = re.compile(
    r"\b(?:column|field|variable|feature)\s+(?:named\s+)?"
    r"(?:`([^`]{1,256})`|\"([^\"]{1,256})\"|([a-zA-Z0-9_][\w.-]{0,255}))",
    re.IGNORECASE,
)
QUOTED_REFERENCE_PATTERN = re.compile(
    r"`([^`]{1,256})`|\"([^\"]{1,256})\""
)


def _tokens(value: str) -> set[str]:
    return set(re.findall(r"[^\W_]+", value.casefold()))


def _reference_position(name: str, question: str) -> int:
    folded_question = question.casefold()
    exact_match = re.search(
        rf"(?<!\w){re.escape(name.casefold())}(?!\w)",
        folded_question,
    )
    if exact_match is not None:
        return exact_match.start()
    token_positions = [
        match.start()
        for token in _tokens(name)
        for match in re.finditer(rf"(?<!\w){re.escape(token)}(?!\w)", folded_question)
    ]
    return min(token_positions, default=len(question))


def _explicit_references(question: str) -> list[str]:
    references = []
    for match in EXPLICIT_REFERENCE_PATTERN.finditer(question):
        references.append(next(group for group in match.groups() if group))
    for match in QUOTED_REFERENCE_PATTERN.finditer(question):
        references.append(next(group for group in match.groups() if group))
    return list(dict.fromkeys(reference.strip() for reference in references))


def _match_columns(
    question: str,
    context: DatasetContext,
) -> tuple[list[ColumnReference], list[str], list[str]]:
    columns = context.columns
    folded_question = question.casefold()
    name_groups: dict[str, list[ContextColumn]] = {}
    for column in columns:
        name_groups.setdefault(column.name.casefold(), []).append(column)

    spans: list[tuple[int, int]] = []
    matched_names: dict[str, ColumnReference] = {}
    ambiguous: set[str] = set()
    occupied_ranges: list[tuple[int, int]] = []
    for folded_name, group in sorted(
        name_groups.items(),
        key=lambda item: (-len(item[0]), item[0]),
    ):
        pattern = re.compile(rf"(?<!\w){re.escape(folded_name)}(?!\w)")
        name_matches = list(pattern.finditer(folded_question))
        if not name_matches:
            continue
        non_overlapping = [
            match
            for match in name_matches
            if not any(
                match.start() < end and start < match.end()
                for start, end in occupied_ranges
            )
        ]
        if not non_overlapping:
            continue
        occupied_ranges.extend(
            (match.start(), match.end()) for match in non_overlapping
        )
        if len(group) > 1:
            ambiguous.update(column.name for column in group)
            continue
        column = group[0]
        matched_names[column.name] = ColumnReference(
            name=column.name,
            semantic_type=column.semantic_type,
        )
        spans.extend((match.start(), match.end()) for match in non_overlapping)

    remaining_question = folded_question
    for start, end in sorted(spans, reverse=True):
        remaining_question = remaining_question[:start] + " " + remaining_question[end:]
    query_tokens = {
        token
        for token in _tokens(remaining_question)
        if token not in STOP_WORDS and len(token) >= 3
    }
    partial_candidates: dict[str, ContextColumn] = {}
    for column in columns:
        if column.name in matched_names or column.name in ambiguous:
            continue
        if query_tokens.intersection(_tokens(column.name)):
            partial_candidates[column.name] = column
    if len(partial_candidates) == 1:
        column = next(iter(partial_candidates.values()))
        matched_names[column.name] = ColumnReference(
            name=column.name,
            semantic_type=column.semantic_type,
        )
    elif len(partial_candidates) > 1:
        ambiguous.update(partial_candidates)

    unknown: list[str] = []
    for reference in _explicit_references(question):
        exact_matches = [
            column
            for column in columns
            if column.name.casefold() == reference.casefold()
        ]
        if exact_matches:
            if len(exact_matches) > 1:
                ambiguous.update(column.name for column in exact_matches)
            else:
                column = exact_matches[0]
                matched_names[column.name] = ColumnReference(
                    name=column.name,
                    semantic_type=column.semantic_type,
                )
            continue

        reference_tokens = _tokens(reference)
        partial_matches = [
            column
            for column in columns
            if reference_tokens.intersection(_tokens(column.name))
        ]
        if len(partial_matches) > 1:
            ambiguous.update(column.name for column in partial_matches)
        elif len(partial_matches) == 1:
            column = partial_matches[0]
            matched_names[column.name] = ColumnReference(
                name=column.name,
                semantic_type=column.semantic_type,
            )
        else:
            unknown.append(reference)

    return (
        sorted(
            matched_names.values(),
            key=lambda reference: _reference_position(reference.name, question),
        ),
        sorted(ambiguous, key=str.casefold),
        list(dict.fromkeys(unknown)),
    )


def _classify_intent(question: str) -> QueryCategory | None:
    normalized = " ".join(question.casefold().split())
    for category, pattern in INTENT_RULES:
        if pattern.search(normalized):
            return category
    return None


def classify_query(
    question: str,
    context: DatasetContext,
) -> QueryClassification:
    """
    Classify a user query for routing and context preparation.

    Changed behavior: Unknown intent is now classified as "dataset_overview"
    to allow the LLM to handle conversational and general questions.
    Only truly ambiguous column references remain flagged as ambiguous.
    """
    if len(question) > MAX_QUERY_CHARACTERS:
        raise ValueError(
            f"Question must be at most {MAX_QUERY_CHARACTERS} characters."
        )

    references, ambiguous, unknown = _match_columns(question, context)
    intended_category = _classify_intent(question)

    # Only mark as ambiguous if there are genuinely ambiguous/unknown column references
    # AND the query seems to be asking about specific columns
    if (ambiguous or unknown) and intended_category in {
        "column_statistics",
        "comparison",
        "correlation",
        "missing_values",
    }:
        return QueryClassification(
            question=question,
            category="unsupported_or_ambiguous",
            status="ambiguous",
            intended_category=intended_category,
            referenced_columns=references,
            ambiguous_column_candidates=ambiguous,
            unknown_column_references=unknown,
        )

    # If no specific intent matched, classify as dataset_overview
    # This allows conversational questions and general inquiries to reach the LLM
    if intended_category is None:
        intended_category = "dataset_overview"

    return QueryClassification(
        question=question,
        category=intended_category,
        status="classified",
        referenced_columns=references,
        ambiguous_column_candidates=[],
        unknown_column_references=[],
    )
