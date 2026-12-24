import json
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

import pytest
from fastapi import HTTPException
from openpyxl import Workbook
from pydantic import ValidationError

from app.ai.context.builder import (
    ContextLimits,
    DatasetContextBudgetError,
    _context_scalar,
    build_dataset_context,
    is_sensitive_column_name,
)
from app.core.database import DATASETS_COLLECTION
from app.core.config import Settings
from app.models.dataset import DatasetDocument
from app.models.user import UserPublic
from app.services import upload_storage
from app.services.dataset_processor import DatasetProcessingError
from app.services.upload_storage import UploadValidationError

USER_A_ID = "00000000-0000-4000-8000-000000000001"
USER_B_ID = "00000000-0000-4000-8000-000000000002"
DATASET_ID = "00000000-0000-4000-8000-000000000101"


class DatasetCollection:
    def __init__(self) -> None:
        self.document: dict[str, object] | None = None

    def find_one(self, query: dict[str, object]) -> dict[str, object] | None:
        if self.document is None:
            return None
        if all(self.document.get(key) == value for key, value in query.items()):
            return dict(self.document)
        return None


def user(user_id: str = USER_A_ID) -> UserPublic:
    now = datetime.now(timezone.utc)
    return UserPublic(
        id=user_id,
        name="Context Test User",
        email="context@example.com",
        created_at=now,
        updated_at=now,
        is_active=True,
    )


def csv_bytes() -> bytes:
    return (
        "age,team,score,password,api_token,email,notes\n"
        "20,red,1,private-password-value,private-token-value,person@example.com,"
        "a-really-long-observation-value\n"
        "20,red,1,private-password-value,private-token-value,person@example.com,"
        "a-really-long-observation-value\n"
        ",blue,3,another-password,another-token,other@example.com,short\n"
        "40,,5,last-password,last-token,last@example.com,final\n"
    ).encode("utf-8")


def xlsx_bytes() -> bytes:
    workbook = Workbook()
    worksheet = workbook.active
    worksheet.append(["age", "category", "secret"])
    worksheet.append([18, "north", "private-value"])
    worksheet.append([22, "south", "private-value"])
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def make_dataset(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    content: bytes,
    file_type: str = "csv",
    *,
    create_file: bool = True,
    owner_id: str = USER_A_ID,
) -> tuple[DatasetDocument, dict[str, DatasetCollection]]:
    upload_directory = tmp_path / "uploads"
    upload_directory.mkdir()
    monkeypatch.setattr(upload_storage, "UPLOAD_DIRECTORY", upload_directory)
    stored_filename = f"{DATASET_ID}.{file_type}"
    if create_file:
        (upload_directory / stored_filename).write_bytes(content)
    dataset = DatasetDocument(
        dataset_id=DATASET_ID,
        user_id=owner_id,
        original_filename=f"private-source.{file_type}",
        stored_filename=stored_filename,
        file_type=file_type,
        file_size=len(content),
    )
    collection = DatasetCollection()
    collection.document = dataset.to_mongo_document()
    return dataset, {DATASETS_COLLECTION: collection}


def test_context_creation_from_csv_reuses_profile_and_eda(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, database = make_dataset(tmp_path, monkeypatch, csv_bytes())

    context = build_dataset_context(DATASET_ID, user(), database)
    columns = {column.name: column for column in context.columns}
    encoded = context.model_dump_json()

    assert str(context.dataset_id) == DATASET_ID
    assert context.row_count == 4
    assert context.column_count == 7
    assert context.quality.analyzed_column_count == 4
    assert context.sample_rows == []
    assert columns["age"].semantic_type == "numeric"
    assert columns["age"].data_type == "float64"
    assert columns["age"].missing_count == 1
    assert columns["age"].missing_percentage == 25.0
    assert columns["age"].numeric_statistics is not None
    assert columns["age"].numeric_statistics.count == 3
    assert columns["team"].semantic_type == "categorical"
    assert columns["team"].categorical_summary is not None
    assert columns["team"].categorical_summary.unique_count == 2
    assert context.quality.duplicate_rows == 1
    assert context.quality.total_missing_values == 2
    assert context.correlations
    assert "private-source.csv" not in encoded
    assert '"preview"' not in encoded
    assert USER_A_ID not in encoded


def test_context_creation_from_xlsx_omits_sensitive_columns(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, database = make_dataset(
        tmp_path,
        monkeypatch,
        xlsx_bytes(),
        file_type="xlsx",
    )

    context = build_dataset_context(DATASET_ID, user(), database)

    assert context.row_count == 2
    assert [column.name for column in context.columns] == ["age", "category"]
    assert context.budget.sensitive_columns_omitted == 1
    assert "private-value" not in context.model_dump_json()


def test_sample_rows_are_evenly_spaced_and_bounded(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, database = make_dataset(tmp_path, monkeypatch, csv_bytes())

    context = build_dataset_context(
        DATASET_ID,
        user(),
        database,
        limits=ContextLimits(max_sample_rows=2),
        include_samples=True,
    )

    assert len(context.sample_rows) == 2
    assert [row["age"] for row in context.sample_rows] == [20.0, 40.0]
    assert all("password" not in row for row in context.sample_rows)


def test_maximum_column_limit_excludes_other_column_details(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, database = make_dataset(tmp_path, monkeypatch, csv_bytes())

    context = build_dataset_context(
        DATASET_ID,
        user(),
        database,
        limits=ContextLimits(max_columns=2),
    )

    assert [column.name for column in context.columns] == ["age", "team"]
    assert context.budget.columns_omitted == 2
    assert all(
        pair.left_column in {"age", "team"}
        and pair.right_column in {"age", "team"}
        for pair in context.correlations
    )
    assert all(
        set(insight.related_columns).issubset({"age", "team"})
        for insight in context.insights
    )


def test_context_budget_is_exactly_measured_and_enforced(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, database = make_dataset(tmp_path, monkeypatch, csv_bytes())
    limits = ContextLimits(
        max_sample_rows=5,
        max_columns=10,
        max_context_characters=1800,
        max_context_tokens=450,
        max_cell_characters=40,
    )

    context = build_dataset_context(
        DATASET_ID,
        user(),
        database,
        limits=limits,
        include_samples=True,
    )
    serialized = context.model_dump_json()

    assert len(serialized) <= limits.max_context_characters
    assert context.budget.serialized_characters == len(serialized)
    assert context.budget.estimated_tokens == (len(serialized) + 3) // 4
    assert context.budget.estimated_tokens <= limits.max_context_tokens
    assert (
        context.budget.sample_rows_omitted
        + context.budget.correlations_omitted
        + context.budget.insights_omitted
        + context.budget.columns_omitted
    ) > 0


def test_unachievable_context_budget_fails_explicitly(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, database = make_dataset(tmp_path, monkeypatch, csv_bytes())

    with pytest.raises(DatasetContextBudgetError):
        build_dataset_context(
            DATASET_ID,
            user(),
            database,
            limits=ContextLimits(
                max_context_characters=256,
                max_context_tokens=64,
                max_columns=1,
                max_insights=0,
                max_correlations=0,
            ),
        )


def test_sensitive_columns_and_values_are_excluded(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, database = make_dataset(tmp_path, monkeypatch, csv_bytes())

    context = build_dataset_context(
        DATASET_ID,
        user(),
        database,
        include_samples=True,
    )
    serialized = context.model_dump_json()

    for sensitive_value in (
        "password",
        "api_token",
        "email",
        "private-password-value",
        "private-token-value",
        "person@example.com",
    ):
        assert sensitive_value not in serialized
    assert context.budget.sensitive_columns_omitted == 3


@pytest.mark.parametrize(
    "column_name",
    [
        "password_hash",
        "apiKey",
        "customer_email",
        "phone_number",
        "customer_id",
        "salary",
        "medical_history",
    ],
)
def test_sensitive_name_heuristic_recognizes_common_fields(
    column_name: str,
) -> None:
    assert is_sensitive_column_name(column_name)


def test_quality_totals_are_scoped_to_non_sensitive_columns(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    content = b"value,password\n1,private\n2,\n"
    _, database = make_dataset(tmp_path, monkeypatch, content)

    context = build_dataset_context(DATASET_ID, user(), database)

    assert context.column_count == 2
    assert context.quality.analyzed_column_count == 1
    assert context.quality.total_missing_values == 0


def test_cell_values_are_truncated_and_metadata_reports_it(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, database = make_dataset(tmp_path, monkeypatch, csv_bytes())

    context = build_dataset_context(
        DATASET_ID,
        user(),
        database,
        limits=ContextLimits(max_cell_characters=12),
        include_samples=True,
    )

    assert context.budget.cell_values_truncated > 0
    assert all(
        len(value) <= 12
        for row in context.sample_rows
        for value in row.values()
        if isinstance(value, str)
    )


def test_non_finite_values_are_normalized_for_safe_json(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    content = b"value,label\n1,finite\ninf,positive\n-inf,negative\n,missing\n"
    _, database = make_dataset(tmp_path, monkeypatch, content)

    context = build_dataset_context(
        DATASET_ID,
        user(),
        database,
        include_samples=True,
    )

    serialized = context.model_dump(mode="json")
    json.dumps(serialized, allow_nan=False)
    value_column = context.columns[0]
    assert value_column.numeric_statistics is not None
    assert value_column.numeric_statistics.infinite_count == 2
    assert context.budget.non_finite_values_normalized > 0
    assert [row["value"] for row in context.sample_rows] == [
        1.0,
        None,
        None,
        None,
    ]


def test_unsupported_values_are_omitted_from_context_scalars() -> None:
    counters = {
        "cell_values_truncated": 0,
        "unsupported_values_omitted": 0,
        "non_finite_values_normalized": 0,
    }

    assert _context_scalar({"nested": "value"}, ContextLimits(), counters) is None
    assert _context_scalar(["nested", "values"], ContextLimits(), counters) is None
    assert counters["unsupported_values_omitted"] == 2


def test_cross_user_access_is_rejected_before_file_read(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, database = make_dataset(tmp_path, monkeypatch, csv_bytes())
    import app.ai.context.builder as context_builder

    def fail_if_loaded(_: DatasetDocument) -> tuple[object, object]:
        pytest.fail("File access happened before ownership verification.")

    monkeypatch.setattr(context_builder, "load_uploaded_dataset", fail_if_loaded)

    with pytest.raises(HTTPException) as error:
        build_dataset_context(DATASET_ID, user(USER_B_ID), database)

    assert error.value.status_code == 404


def test_missing_physical_file_is_handled_as_not_found(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, database = make_dataset(
        tmp_path,
        monkeypatch,
        csv_bytes(),
        create_file=False,
    )

    with pytest.raises(UploadValidationError) as error:
        build_dataset_context(DATASET_ID, user(), database)

    assert error.value.status_code == 404


def test_path_traversal_metadata_is_rejected_before_file_access(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _, database = make_dataset(tmp_path, monkeypatch, csv_bytes())
    collection = database[DATASETS_COLLECTION]
    assert collection.document is not None
    collection.document["stored_filename"] = "../../outside.csv"
    import app.ai.context.builder as context_builder

    def fail_if_loaded(_: DatasetDocument) -> tuple[object, object]:
        pytest.fail("Invalid storage metadata reached file access.")

    monkeypatch.setattr(context_builder, "load_uploaded_dataset", fail_if_loaded)

    with pytest.raises(HTTPException) as error:
        build_dataset_context(DATASET_ID, user(), database)

    assert error.value.status_code == 404


def test_malformed_dataset_uses_existing_processing_error(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    malformed_csv = b"first,second\n1,2\n3,4,5\n"
    _, database = make_dataset(tmp_path, monkeypatch, malformed_csv)

    with pytest.raises(DatasetProcessingError) as error:
        build_dataset_context(DATASET_ID, user(), database)

    assert error.value.status_code == 400


@pytest.mark.parametrize(
    "values",
    [
        {"max_sample_rows": 21},
        {"max_columns": 101},
        {"max_context_characters": 50_001},
        {"max_context_tokens": 12_501},
    ],
)
def test_context_limits_are_bounded(values: dict[str, int]) -> None:
    with pytest.raises(ValidationError):
        ContextLimits(**values)


def test_context_limits_load_bounded_values_from_settings() -> None:
    config = Settings(
        _env_file=None,
        ai_context_max_sample_rows=8,
        ai_context_max_columns=40,
        ai_context_max_characters=10_000,
        ai_context_max_tokens=2_500,
    )

    limits = ContextLimits.from_settings(config)

    assert limits.max_sample_rows == 8
    assert limits.max_columns == 40
    assert limits.max_context_characters == 10_000
    assert limits.max_context_tokens == 2_500
    with pytest.raises(ValidationError):
        Settings(_env_file=None, ai_context_max_sample_rows=21)
