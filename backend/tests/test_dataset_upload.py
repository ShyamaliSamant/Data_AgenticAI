from collections.abc import Iterator
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from uuid import UUID
from zipfile import ZIP_DEFLATED, ZipFile

import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook
from pymongo.errors import PyMongoError

from app.api.dependencies.auth import get_current_user
from app.core.database import DATASETS_COLLECTION, get_database
from app.main import app
from app.models.user import UserPublic
from app.services import upload_storage

client = TestClient(app)
USER_A_ID = "00000000-0000-4000-8000-000000000001"
USER_B_ID = "00000000-0000-4000-8000-000000000002"


class DatasetCollection:
    def __init__(self) -> None:
        self.documents: dict[str, dict[str, object]] = {}
        self.insert_error: Exception | None = None
        self.delete_error: Exception | None = None

    def insert_one(self, document: dict[str, object]) -> None:
        if self.insert_error is not None:
            raise self.insert_error
        dataset_id = str(document["dataset_id"])
        if dataset_id in self.documents:
            raise RuntimeError("duplicate dataset identifier")
        self.documents[dataset_id] = dict(document)

    def find_one(self, query: dict[str, object]) -> dict[str, object] | None:
        for document in self.documents.values():
            if all(document.get(key) == value for key, value in query.items()):
                return dict(document)
        return None

    def delete_one(self, query: dict[str, object]) -> SimpleNamespace:
        if self.delete_error is not None:
            raise self.delete_error
        for dataset_id, document in self.documents.items():
            if all(document.get(key) == value for key, value in query.items()):
                del self.documents[dataset_id]
                return SimpleNamespace(deleted_count=1)
        return SimpleNamespace(deleted_count=0)


class DatasetAPIState:
    def __init__(self, collection: DatasetCollection) -> None:
        self.collection = collection

    @staticmethod
    def user(user_id: str) -> UserPublic:
        return UserPublic(
            id=user_id,
            name="Dataset Test User",
            email="dataset@example.com",
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
            is_active=True,
        )

    def authenticate_as(self, user_id: str) -> None:
        app.dependency_overrides[get_current_user] = lambda: self.user(user_id)


@pytest.fixture(autouse=True)
def dataset_api() -> Iterator[DatasetAPIState]:
    previous_overrides = app.dependency_overrides.copy()
    collection = DatasetCollection()
    database = {DATASETS_COLLECTION: collection}
    app.dependency_overrides[get_database] = lambda: database
    state = DatasetAPIState(collection)
    state.authenticate_as(USER_A_ID)

    yield state

    app.dependency_overrides.clear()
    app.dependency_overrides.update(previous_overrides)


@pytest.fixture
def upload_directory(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    directory = tmp_path / "uploads"
    monkeypatch.setattr(upload_storage, "UPLOAD_DIRECTORY", directory)
    return directory


def make_xlsx(rows: list[tuple[object, ...]] | None = None) -> bytes:
    buffer = BytesIO()
    workbook = Workbook()
    worksheet = workbook.active
    worksheet.append(["name", "age", "city"])
    for row in rows or [("Amit", 25, "Delhi")]:
        worksheet.append(row)
    workbook.save(buffer)
    return buffer.getvalue()


def test_valid_csv_upload_returns_created_response(upload_directory: Path) -> None:
    response = client.post(
        "/api/datasets/upload",
        files={"file": ("customers.csv", b"name\nAda\n", "application/octet-stream")},
    )

    assert response.status_code == 201
    body = response.json()
    UUID(body["upload_id"])
    assert body["filename"] == "customers.csv"
    assert body["file_type"] == "csv"
    assert body["size_bytes"] == len(b"name\nAda\n")
    assert body["status"] == "uploaded"
    assert (upload_directory / f"{body['upload_id']}.csv").read_bytes() == b"name\nAda\n"


def test_valid_xlsx_upload_returns_created_response(upload_directory: Path) -> None:
    content = make_xlsx()
    response = client.post(
        "/api/datasets/upload",
        files={"file": ("report.xlsx", content, "text/plain")},
    )

    assert response.status_code == 201
    body = response.json()
    UUID(body["upload_id"])
    assert body["filename"] == "report.xlsx"
    assert body["file_type"] == "xlsx"
    assert body["size_bytes"] == len(content)
    assert body["status"] == "uploaded"
    assert (upload_directory / f"{body['upload_id']}.xlsx").read_bytes() == content


def test_empty_file_is_rejected(upload_directory: Path) -> None:
    response = client.post(
        "/api/datasets/upload",
        files={"file": ("empty.csv", b"", "text/csv")},
    )

    assert response.status_code == 400
    assert response.json() == {"detail": "Uploaded file is empty."}
    assert list(upload_directory.iterdir()) == []


@pytest.mark.parametrize(
    "filename",
    ["legacy.xls", "data.json", "notes.txt", "report.pdf", "run.exe"],
)
def test_unsupported_extension_is_rejected(
    upload_directory: Path,
    filename: str,
) -> None:
    response = client.post(
        "/api/datasets/upload",
        files={"file": (filename, b"content", "text/csv")},
    )

    assert response.status_code == 415
    assert not upload_directory.exists()


def test_invalid_csv_encoding_is_rejected(upload_directory: Path) -> None:
    response = client.post(
        "/api/datasets/upload",
        files={"file": ("invalid.csv", b"name\n\xff\n", "text/csv")},
    )

    assert response.status_code == 400
    assert response.json() == {"detail": "CSV files must use UTF-8 encoding."}
    assert list(upload_directory.iterdir()) == []


def test_invalid_xlsx_content_is_rejected(upload_directory: Path) -> None:
    response = client.post(
        "/api/datasets/upload",
        files={"file": ("invalid.xlsx", b"not a zip file", "application/octet-stream")},
    )

    assert response.status_code == 400
    assert response.json() == {"detail": "Invalid XLSX file structure."}
    assert list(upload_directory.iterdir()) == []


def test_xlsx_zip_without_office_structure_is_rejected(upload_directory: Path) -> None:
    buffer = BytesIO()
    with ZipFile(buffer, "w", ZIP_DEFLATED) as archive:
        archive.writestr("not-a-workbook.xml", "<root/>")

    response = client.post(
        "/api/datasets/upload",
        files={"file": ("invalid.xlsx", buffer.getvalue(), "application/zip")},
    )

    assert response.status_code == 400
    assert response.json() == {"detail": "Invalid XLSX file structure."}
    assert list(upload_directory.iterdir()) == []


def test_upload_at_size_limit_is_accepted(upload_directory: Path) -> None:
    content = b"a" * upload_storage.MAX_UPLOAD_SIZE
    response = client.post(
        "/api/datasets/upload",
        files={"file": ("maximum.csv", content, "text/csv")},
    )

    assert response.status_code == 201
    body = response.json()
    assert body["size_bytes"] == upload_storage.MAX_UPLOAD_SIZE
    assert (upload_directory / f"{body['upload_id']}.csv").stat().st_size == len(content)


def test_oversized_upload_is_rejected(upload_directory: Path) -> None:
    content = b"a" * (upload_storage.MAX_UPLOAD_SIZE + 1)
    response = client.post(
        "/api/datasets/upload",
        files={"file": ("large.csv", content, "text/csv")},
    )

    assert response.status_code == 413
    assert response.json() == {"detail": "File exceeds the 10 MB limit."}
    assert list(upload_directory.iterdir()) == []


def test_path_traversal_filename_is_sanitized_and_stays_in_upload_directory(
    upload_directory: Path,
    tmp_path: Path,
) -> None:
    response = client.post(
        "/api/datasets/upload",
        files={"file": ("../../escaped.csv", b"column\nvalue\n", "text/csv")},
    )

    assert response.status_code == 201
    body = response.json()
    assert body["filename"] == "escaped.csv"
    saved_file = upload_directory / f"{body['upload_id']}.csv"
    assert saved_file.parent == upload_directory
    assert saved_file.is_file()
    assert not (tmp_path / "escaped.csv").exists()
    profile = client.get(f"/api/datasets/{body['upload_id']}/profile")
    assert profile.status_code == 200
    assert profile.json()["filename"] == "escaped.csv"


def test_same_original_filename_creates_distinct_uploads(upload_directory: Path) -> None:
    first_content = b"value\nfirst\n"
    second_content = b"value\nsecond\n"

    first = client.post(
        "/api/datasets/upload",
        files={"file": ("same.csv", first_content, "text/csv")},
    )
    second = client.post(
        "/api/datasets/upload",
        files={"file": ("same.csv", second_content, "text/csv")},
    )

    assert first.status_code == second.status_code == 201
    first_id = first.json()["upload_id"]
    second_id = second.json()["upload_id"]
    assert first_id != second_id
    assert (upload_directory / f"{first_id}.csv").read_bytes() == first_content
    assert (upload_directory / f"{second_id}.csv").read_bytes() == second_content


def test_csv_profile_returns_shape_schema_quality_and_limited_preview(
    upload_directory: Path,
) -> None:
    rows = [
        ("Amit", "25", "Delhi"),
        ("Sara", "30", "Mumbai"),
        ("Missing Age", "", "Jaipur"),
    ]
    rows.extend((f"Person {index}", str(20 + index), "Pune") for index in range(3, 10))
    rows.extend([("Amit", "25", "Delhi"), ("Extra", "40", "Delhi")])
    csv_content = "name,age,city\n" + "".join(
        ",".join(row) + "\n" for row in rows
    )
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("customers.csv", csv_content.encode("utf-8"), "text/plain")},
    )
    assert uploaded.status_code == 201

    response = client.get(
        f"/api/datasets/{uploaded.json()['upload_id']}/profile"
    )

    assert response.status_code == 200
    profile = response.json()
    assert profile["filename"] == "customers.csv"
    assert profile["file_type"] == "csv"
    assert profile["shape"] == {"rows": 12, "columns": 3}
    assert len(profile["preview"]) == 10
    assert profile["preview"][0] == {"name": "Amit", "age": 25.0, "city": "Delhi"}
    assert profile["preview"][2]["age"] is None
    assert profile["columns"] == [
        {
            "name": "name",
            "dtype": "str",
            "missing_count": 0,
            "missing_percentage": 0.0,
            "unique_count": 11,
            "category": "categorical",
        },
        {
            "name": "age",
            "dtype": "float64",
            "missing_count": 1,
            "missing_percentage": 8.33,
            "unique_count": 9,
            "category": "numeric",
        },
        {
            "name": "city",
            "dtype": "str",
            "missing_count": 0,
            "missing_percentage": 0.0,
            "unique_count": 4,
            "category": "categorical",
        },
    ]
    assert profile["quality"] == {
        "total_missing_values": 1,
        "duplicate_rows": 1,
        "duplicate_percentage": 8.33,
    }
    assert profile["numeric_columns"] == ["age"]
    assert profile["categorical_columns"] == ["name", "city"]


def test_xlsx_profile_uses_first_worksheet(upload_directory: Path) -> None:
    workbook = Workbook()
    first_sheet = workbook.active
    first_sheet.title = "First"
    first_sheet.append(["name", "age", "city"])
    first_sheet.append(["Amit", 25, "Delhi"])
    first_sheet.append(["Sara", None, "Mumbai"])
    second_sheet = workbook.create_sheet("Second")
    second_sheet.append(["ignored"])
    second_sheet.append(["other data"])
    buffer = BytesIO()
    workbook.save(buffer)
    content = buffer.getvalue()

    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("customers.xlsx", content, "application/octet-stream")},
    )
    assert uploaded.status_code == 201

    response = client.get(f"/api/datasets/{uploaded.json()['upload_id']}/profile")

    assert response.status_code == 200
    profile = response.json()
    assert profile["filename"] == "customers.xlsx"
    assert profile["file_type"] == "xlsx"
    assert profile["shape"] == {"rows": 2, "columns": 3}
    assert profile["preview"][0] == {"name": "Amit", "age": 25, "city": "Delhi"}
    assert profile["preview"][1]["age"] is None
    assert profile["numeric_columns"] == ["age"]
    assert profile["categorical_columns"] == ["name", "city"]


def test_header_only_csv_returns_empty_profile(upload_directory: Path) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("empty-dataset.csv", b"name,age\n", "text/csv")},
    )
    assert uploaded.status_code == 201

    response = client.get(f"/api/datasets/{uploaded.json()['upload_id']}/profile")

    assert response.status_code == 200
    profile = response.json()
    assert profile["shape"] == {"rows": 0, "columns": 2}
    assert profile["preview"] == []
    assert profile["quality"] == {
        "total_missing_values": 0,
        "duplicate_rows": 0,
        "duplicate_percentage": 0.0,
    }


def test_profile_rejects_invalid_and_unknown_upload_ids(
    upload_directory: Path,
) -> None:
    invalid = client.get("/api/datasets/not-a-uuid/profile")
    unknown = client.get("/api/datasets/00000000-0000-4000-8000-000000000001/profile")

    assert invalid.status_code == 400
    assert invalid.json() == {"detail": "Invalid upload ID."}
    assert unknown.status_code == 404
    assert unknown.json() == {"detail": "Uploaded dataset was not found."}


def test_profile_does_not_expose_legacy_upload_without_owner_metadata(
    upload_directory: Path,
) -> None:
    upload_id = "00000000-0000-4000-8000-000000000002"
    upload_directory.mkdir(parents=True)
    (upload_directory / f"{upload_id}.csv").write_text(
        "value\n1\n",
        encoding="utf-8",
    )

    response = client.get(f"/api/datasets/{upload_id}/profile")

    assert response.status_code == 404
    assert response.json() == {"detail": "Uploaded dataset was not found."}


def test_eda_api_returns_calculated_csv_analysis(upload_directory: Path) -> None:
    content = b"x,y,group\n1,2,A\n2,4,A\n3,6,A\n4,8,B\n"
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("analysis.csv", content, "text/csv")},
    )
    assert uploaded.status_code == 201

    response = client.get(f"/api/datasets/{uploaded.json()['upload_id']}/eda")

    assert response.status_code == 200
    report = response.json()
    overview = report["overview"]
    assert {
        key: value
        for key, value in overview.items()
        if key != "memory_usage_bytes"
    } == {
        "total_rows": 4,
        "total_columns": 3,
        "numeric_columns": 2,
        "categorical_columns": 1,
        "datetime_columns": 0,
    }
    # The two four-row int64 columns alone require 64 bytes; deep string and
    # index accounting varies across Python and pandas versions.
    assert overview["memory_usage_bytes"] >= 4 * 2 * 8
    assert report["numeric_analysis"]["x"]["mean"] == 2.5
    assert report["numeric_analysis"]["y"]["median"] == 5.0
    assert report["correlation_matrix"]["x"]["y"] == 1.0
    assert report["categorical_analysis"]["group"]["most_frequent_value"] == "A"
    assert any(insight["type"] == "high_correlation" for insight in report["insights"])


def test_eda_api_accepts_xlsx_and_handles_invalid_or_unknown_ids(
    upload_directory: Path,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={
            "file": (
                "analysis.xlsx",
                make_xlsx([("Amit", 25, "Delhi"), ("Sara", 30, "Mumbai")]),
                "application/octet-stream",
            )
        },
    )
    assert uploaded.status_code == 201
    xlsx_report = client.get(f"/api/datasets/{uploaded.json()['upload_id']}/eda")
    invalid_id = client.get("/api/datasets/invalid/eda")
    missing_id = client.get(
        "/api/datasets/00000000-0000-4000-8000-000000000003/eda"
    )

    assert xlsx_report.status_code == 200
    assert xlsx_report.json()["file_type"] == "xlsx"
    assert xlsx_report.json()["overview"]["total_rows"] == 2
    assert invalid_id.status_code == 400
    assert missing_id.status_code == 404


def test_profile_rejects_corrupted_csv(upload_directory: Path) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={
            "file": (
                "malformed.csv",
                b"a,b\n1,2\n3,4,5\n",
                "text/csv",
            )
        },
    )
    assert uploaded.status_code == 201

    response = client.get(f"/api/datasets/{uploaded.json()['upload_id']}/profile")

    assert response.status_code == 400
    assert response.json() == {"detail": "CSV file is malformed or invalid."}


def test_profile_rejects_corrupted_xlsx(upload_directory: Path) -> None:
    content = make_xlsx()
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("corrupted.xlsx", content, "application/octet-stream")},
    )
    assert uploaded.status_code == 201
    upload_id = uploaded.json()["upload_id"]
    (upload_directory / f"{upload_id}.xlsx").write_bytes(b"x" * len(content))

    response = client.get(f"/api/datasets/{upload_id}/profile")

    assert response.status_code == 400
    assert response.json() == {"detail": "XLSX file is malformed or corrupted."}


def test_profile_rejects_processing_row_and_column_limits(
    upload_directory: Path,
) -> None:
    too_many_rows = ("value\n" + "1\n" * 100_001).encode("utf-8")
    row_upload = client.post(
        "/api/datasets/upload",
        files={"file": ("many-rows.csv", too_many_rows, "text/csv")},
    )
    column_header = ",".join(f"column_{index}" for index in range(201))
    column_upload = client.post(
        "/api/datasets/upload",
        files={
            "file": (
                "many-columns.csv",
                f"{column_header}\n{','.join(['x'] * 201)}\n".encode("utf-8"),
                "text/csv",
            )
        },
    )
    assert row_upload.status_code == column_upload.status_code == 201

    row_response = client.get(
        f"/api/datasets/{row_upload.json()['upload_id']}/profile"
    )
    column_response = client.get(
        f"/api/datasets/{column_upload.json()['upload_id']}/profile"
    )

    assert row_response.status_code == 413
    assert row_response.json() == {
        "detail": "Dataset exceeds the 100000-row processing limit."
    }
    assert column_response.status_code == 413
    assert column_response.json() == {
        "detail": "Dataset exceeds the 200-column processing limit."
    }


def test_storage_failure_returns_safe_generic_error(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    not_a_directory = tmp_path / "occupied"
    not_a_directory.write_text("not a directory", encoding="utf-8")
    monkeypatch.setattr(upload_storage, "UPLOAD_DIRECTORY", not_a_directory)

    response = client.post(
        "/api/datasets/upload",
        files={"file": ("valid.csv", b"value\n1\n", "text/csv")},
    )

    assert response.status_code == 500
    assert response.json() == {"detail": "Unable to store uploaded file."}
    assert str(tmp_path) not in response.text


def test_unauthenticated_upload_is_rejected(
    upload_directory: Path,
) -> None:
    current_user_override = app.dependency_overrides.pop(get_current_user)
    try:
        response = client.post(
            "/api/datasets/upload",
            files={"file": ("customers.csv", b"name\nAda\n", "text/csv")},
        )
    finally:
        app.dependency_overrides[get_current_user] = current_user_override

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    assert not upload_directory.exists()


def test_unauthenticated_profile_is_rejected(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("customers.csv", b"value\nprivate\n", "text/csv")},
    )
    current_user_override = app.dependency_overrides.pop(get_current_user)
    try:
        response = client.get(
            f"/api/datasets/{uploaded.json()['upload_id']}/profile"
        )
    finally:
        app.dependency_overrides[get_current_user] = current_user_override

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_authenticated_upload_persists_authenticated_owner(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    response = client.post(
        "/api/datasets/upload",
        files={"file": ("customers.csv", b"name\nAda\n", "text/csv")},
    )

    assert response.status_code == 201
    dataset = dataset_api.collection.documents[response.json()["upload_id"]]
    assert dataset["user_id"] == USER_A_ID
    assert dataset["original_filename"] == "customers.csv"
    assert dataset["stored_filename"] == f"{response.json()['upload_id']}.csv"
    assert "path" not in dataset


def test_user_id_request_field_cannot_override_authenticated_owner(
    dataset_api: DatasetAPIState,
) -> None:
    dataset_api.authenticate_as(USER_B_ID)
    response = client.post(
        "/api/datasets/upload",
        data={"user_id": USER_A_ID},
        files={"file": ("customers.csv", b"name\nAda\n", "text/csv")},
    )

    assert response.status_code == 201
    dataset = dataset_api.collection.documents[response.json()["upload_id"]]
    assert dataset["user_id"] == USER_B_ID


def test_owner_can_access_dataset_profile(
    upload_directory: Path,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("private.csv", b"value\nowned\n", "text/csv")},
    )
    response = client.get(
        f"/api/datasets/{uploaded.json()['upload_id']}/profile"
    )

    assert response.status_code == 200
    assert response.json()["preview"] == [{"value": "owned"}]


def test_other_user_cannot_access_dataset(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("private.csv", b"value\nowned\n", "text/csv")},
    )
    dataset_api.authenticate_as(USER_B_ID)

    response = client.get(
        f"/api/datasets/{uploaded.json()['upload_id']}/profile"
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "Uploaded dataset was not found."}


def test_other_user_cannot_access_dataset_preview(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("private.csv", b"value\nsecret\n", "text/csv")},
    )
    dataset_api.authenticate_as(USER_B_ID)

    response = client.get(
        f"/api/datasets/{uploaded.json()['upload_id']}/profile"
    )

    assert response.status_code == 404
    assert "secret" not in response.text
    assert response.json() == {"detail": "Uploaded dataset was not found."}


def test_other_user_cannot_access_dataset_profile(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("private.csv", b"value\nowned\n", "text/csv")},
    )
    dataset_api.authenticate_as(USER_B_ID)

    response = client.get(
        f"/api/datasets/{uploaded.json()['upload_id']}/profile"
    )

    assert response.status_code == 404


def test_other_user_cannot_access_dataset_eda(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("private.csv", b"x,y\n1,2\n2,4\n", "text/csv")},
    )
    dataset_api.authenticate_as(USER_B_ID)

    response = client.get(
        f"/api/datasets/{uploaded.json()['upload_id']}/eda"
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "Uploaded dataset was not found."}


def test_user_cannot_read_dataset_owned_by_another_user_in_reverse(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    dataset_api.authenticate_as(USER_B_ID)
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("private.csv", b"value\nsecret\n", "text/csv")},
    )
    dataset_api.authenticate_as(USER_A_ID)

    response = client.get(
        f"/api/datasets/{uploaded.json()['upload_id']}/profile"
    )

    assert response.status_code == 404
    assert "private.csv" not in response.text
    assert "secret" not in response.text


def test_nonexistent_dataset_returns_404() -> None:
    response = client.get(
        "/api/datasets/00000000-0000-4000-8000-000000000099/profile"
    )

    assert response.status_code == 404
    assert response.json() == {"detail": "Uploaded dataset was not found."}


def test_metadata_failure_cleans_up_saved_file(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    dataset_api.collection.insert_error = PyMongoError("database unavailable")

    response = client.post(
        "/api/datasets/upload",
        files={"file": ("customers.csv", b"name\nAda\n", "text/csv")},
    )

    assert response.status_code == 503
    assert response.json() == {
        "detail": "Database is temporarily unavailable."
    }
    assert list(upload_directory.iterdir()) == []


def test_missing_physical_file_returns_safe_not_found(
    upload_directory: Path,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("customers.csv", b"value\n1\n", "text/csv")},
    )
    upload_id = uploaded.json()["upload_id"]
    (upload_directory / f"{upload_id}.csv").unlink()

    response = client.get(f"/api/datasets/{upload_id}/profile")

    assert response.status_code == 404
    assert response.json() == {"detail": "Uploaded dataset was not found."}


def test_storage_path_from_metadata_cannot_traverse_upload_directory(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("customers.csv", b"value\n1\n", "text/csv")},
    )
    upload_id = uploaded.json()["upload_id"]
    outside_path = upload_directory.parent / "outside.csv"
    outside_path.write_text("secret\nvalue\n", encoding="utf-8")
    dataset_api.collection.documents[upload_id]["stored_filename"] = (
        f"../{outside_path.name}"
    )

    response = client.get(f"/api/datasets/{upload_id}/profile")

    assert response.status_code == 404
    assert outside_path.read_text(encoding="utf-8") == "secret\nvalue\n"


def test_other_user_cannot_delete_dataset_file(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("private.csv", b"value\nowned\n", "text/csv")},
    )
    upload_id = uploaded.json()["upload_id"]
    stored_path = upload_directory / f"{upload_id}.csv"
    dataset_api.authenticate_as(USER_B_ID)

    response = client.delete(f"/api/datasets/{upload_id}")

    assert response.status_code == 404
    assert stored_path.read_bytes() == b"value\nowned\n"
    assert upload_id in dataset_api.collection.documents


def test_user_cannot_delete_another_users_dataset_in_reverse(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    dataset_api.authenticate_as(USER_B_ID)
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("private.csv", b"value\nowned\n", "text/csv")},
    )
    upload_id = uploaded.json()["upload_id"]
    stored_path = upload_directory / f"{upload_id}.csv"
    dataset_api.authenticate_as(USER_A_ID)

    response = client.delete(f"/api/datasets/{upload_id}")

    assert response.status_code == 404
    assert stored_path.read_bytes() == b"value\nowned\n"
    assert upload_id in dataset_api.collection.documents


def test_owner_can_delete_dataset_and_file(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("private.csv", b"value\nowned\n", "text/csv")},
    )
    upload_id = uploaded.json()["upload_id"]
    stored_path = upload_directory / f"{upload_id}.csv"

    response = client.delete(f"/api/datasets/{upload_id}")

    assert response.status_code == 204
    assert not stored_path.exists()
    assert upload_id not in dataset_api.collection.documents


def test_deleted_dataset_cannot_be_accessed_again(
    upload_directory: Path,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("private.csv", b"value\nowned\n", "text/csv")},
    )
    upload_id = uploaded.json()["upload_id"]

    deleted = client.delete(f"/api/datasets/{upload_id}")
    profile = client.get(f"/api/datasets/{upload_id}/profile")
    eda = client.get(f"/api/datasets/{upload_id}/eda")

    assert deleted.status_code == 204
    assert profile.status_code == eda.status_code == 404
    assert profile.json() == eda.json() == {
        "detail": "Uploaded dataset was not found."
    }
    assert not (upload_directory / f"{upload_id}.csv").exists()


def test_database_failure_during_delete_restores_dataset_file(
    upload_directory: Path,
    dataset_api: DatasetAPIState,
) -> None:
    uploaded = client.post(
        "/api/datasets/upload",
        files={"file": ("private.csv", b"value\nowned\n", "text/csv")},
    )
    upload_id = uploaded.json()["upload_id"]
    stored_path = upload_directory / f"{upload_id}.csv"
    dataset_api.collection.delete_error = PyMongoError("database unavailable")

    response = client.delete(f"/api/datasets/{upload_id}")

    assert response.status_code == 503
    assert stored_path.read_bytes() == b"value\nowned\n"
    assert upload_id in dataset_api.collection.documents
