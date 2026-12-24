"""Tests for GET /api/datasets endpoint."""
from collections.abc import Iterator
from datetime import datetime, timezone, timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.api.dependencies.auth import get_current_user
from app.core.database import DATASETS_COLLECTION, get_database
from app.main import app
from app.models.user import UserPublic

client = TestClient(app)
USER_A_ID = "00000000-0000-4000-8000-000000000001"
USER_B_ID = "00000000-0000-4000-8000-000000000002"


class DatasetCollection:
    """Mock dataset collection for testing."""

    def __init__(self) -> None:
        self.documents: dict[str, dict[str, object]] = {}
        self.query_error: Exception | None = None

    def insert_one(self, document: dict[str, object]) -> None:
        dataset_id = str(document["dataset_id"])
        self.documents[dataset_id] = dict(document)

    def find(self, query: dict[str, object]) -> "MockCursor":
        """Return a mock cursor for find operations."""
        if self.query_error is not None:
            raise self.query_error

        # Filter documents by query
        matches = []
        for document in self.documents.values():
            if all(document.get(key) == value for key, value in query.items()):
                matches.append(dict(document))

        return MockCursor(matches)

    def count_documents(self, query: dict[str, object]) -> int:
        """Count documents matching query."""
        if self.query_error is not None:
            raise self.query_error

        count = 0
        for document in self.documents.values():
            if all(document.get(key) == value for key, value in query.items()):
                count += 1
        return count


class MockCursor:
    """Mock MongoDB cursor for testing."""

    def __init__(self, documents: list[dict[str, object]]) -> None:
        self.documents = documents
        self._sort_field: str | None = None
        self._sort_order: int = 1
        self._skip_count: int = 0
        self._limit_count: int | None = None

    def sort(self, field: str, order: int = 1) -> "MockCursor":
        """Sort documents by field."""
        self._sort_field = field
        self._sort_order = order
        return self

    def skip(self, count: int) -> "MockCursor":
        """Skip first n documents."""
        self._skip_count = count
        return self

    def limit(self, count: int) -> "MockCursor":
        """Limit number of documents."""
        self._limit_count = count
        return self

    def __iter__(self):
        """Make cursor iterable."""
        docs = self.documents.copy()

        # Apply sorting
        if self._sort_field:
            reverse = self._sort_order == -1
            docs.sort(
                key=lambda d: d.get(self._sort_field, datetime.min.replace(tzinfo=timezone.utc)),
                reverse=reverse
            )

        # Apply skip and limit
        if self._skip_count:
            docs = docs[self._skip_count:]
        if self._limit_count:
            docs = docs[:self._limit_count]

        return iter(docs)


class DatasetListAPIState:
    """Test state manager."""

    def __init__(self, collection: DatasetCollection) -> None:
        self.collection = collection

    @staticmethod
    def user(user_id: str) -> UserPublic:
        return UserPublic(
            id=user_id,
            name="Test User",
            email=f"user-{user_id}@example.com",
            created_at=datetime.now(timezone.utc),
            updated_at=datetime.now(timezone.utc),
            is_active=True,
        )

    def authenticate_as(self, user_id: str) -> None:
        app.dependency_overrides[get_current_user] = lambda: self.user(user_id)

    def add_dataset(
        self,
        user_id: str,
        dataset_id: str,
        filename: str = "test.csv",
        file_type: str = "csv",
        file_size: int = 1024,
        created_at: datetime | None = None,
    ) -> None:
        """Add a dataset to the mock collection."""
        if created_at is None:
            created_at = datetime.now(timezone.utc)

        document = {
            "_id": dataset_id,
            "dataset_id": dataset_id,
            "user_id": user_id,
            "original_filename": filename,
            "stored_filename": f"{dataset_id}.{file_type}",
            "file_type": file_type,
            "file_size": file_size,
            "created_at": created_at,
        }
        self.collection.insert_one(document)


@pytest.fixture(autouse=True)
def dataset_list_api() -> Iterator[DatasetListAPIState]:
    """Setup test fixture with mock database."""
    previous_overrides = app.dependency_overrides.copy()
    collection = DatasetCollection()
    database = {DATASETS_COLLECTION: collection}
    app.dependency_overrides[get_database] = lambda: database
    state = DatasetListAPIState(collection)
    state.authenticate_as(USER_A_ID)

    yield state

    app.dependency_overrides.clear()
    app.dependency_overrides.update(previous_overrides)


def test_list_datasets_requires_authentication(dataset_list_api: DatasetListAPIState) -> None:
    """Test that unauthenticated requests are rejected."""
    app.dependency_overrides.clear()

    response = client.get("/api/datasets")

    assert response.status_code == 401


def test_list_datasets_empty(dataset_list_api: DatasetListAPIState) -> None:
    """Test listing datasets when user has none."""
    response = client.get("/api/datasets")

    assert response.status_code == 200
    data = response.json()
    assert data["items"] == []
    assert data["page"] == 1
    assert data["page_size"] == 20
    assert data["total"] == 0


def test_list_datasets_single(dataset_list_api: DatasetListAPIState) -> None:
    """Test listing a single dataset."""
    dataset_id = "10000000-0000-4000-8000-000000000001"
    created_at = datetime(2024, 1, 15, 10, 30, 0, tzinfo=timezone.utc)

    dataset_list_api.add_dataset(
        user_id=USER_A_ID,
        dataset_id=dataset_id,
        filename="sales_data.csv",
        file_type="csv",
        file_size=2048,
        created_at=created_at,
    )

    response = client.get("/api/datasets")

    assert response.status_code == 200
    data = response.json()
    assert len(data["items"]) == 1
    assert data["items"][0]["upload_id"] == dataset_id
    assert data["items"][0]["filename"] == "sales_data.csv"
    assert data["items"][0]["file_type"] == "csv"
    assert data["items"][0]["size_bytes"] == 2048
    assert data["items"][0]["created_at"] == created_at.isoformat()
    assert data["total"] == 1


def test_list_datasets_sorted_newest_first(dataset_list_api: DatasetListAPIState) -> None:
    """Test that datasets are sorted by creation date (newest first)."""
    now = datetime.now(timezone.utc)

    # Add datasets in random order
    dataset_list_api.add_dataset(
        USER_A_ID,
        "20000000-0000-4000-8000-000000000002",
        "middle.csv",
        created_at=now - timedelta(days=5),
    )
    dataset_list_api.add_dataset(
        USER_A_ID,
        "20000000-0000-4000-8000-000000000001",
        "newest.csv",
        created_at=now,
    )
    dataset_list_api.add_dataset(
        USER_A_ID,
        "20000000-0000-4000-8000-000000000003",
        "oldest.csv",
        created_at=now - timedelta(days=10),
    )

    response = client.get("/api/datasets")

    assert response.status_code == 200
    data = response.json()
    assert len(data["items"]) == 3
    # Verify newest first order
    assert data["items"][0]["filename"] == "newest.csv"
    assert data["items"][1]["filename"] == "middle.csv"
    assert data["items"][2]["filename"] == "oldest.csv"


def test_list_datasets_user_isolation(dataset_list_api: DatasetListAPIState) -> None:
    """Test that users only see their own datasets."""
    # Add datasets for user A
    dataset_list_api.add_dataset(USER_A_ID, "30000000-0000-4000-8000-000000000001", "user_a_1.csv")
    dataset_list_api.add_dataset(USER_A_ID, "30000000-0000-4000-8000-000000000002", "user_a_2.csv")

    # Add datasets for user B
    dataset_list_api.add_dataset(USER_B_ID, "30000000-0000-4000-8000-000000000003", "user_b_1.csv")

    # User A should only see their datasets
    response = client.get("/api/datasets")
    assert response.status_code == 200
    data = response.json()
    assert len(data["items"]) == 2
    assert data["total"] == 2
    assert all(item["filename"].startswith("user_a") for item in data["items"])

    # Switch to user B
    dataset_list_api.authenticate_as(USER_B_ID)
    response = client.get("/api/datasets")
    assert response.status_code == 200
    data = response.json()
    assert len(data["items"]) == 1
    assert data["total"] == 1
    assert data["items"][0]["filename"] == "user_b_1.csv"


def test_list_datasets_pagination_default(dataset_list_api: DatasetListAPIState) -> None:
    """Test pagination with default parameters."""
    # Add 25 datasets
    for i in range(25):
        dataset_list_api.add_dataset(
            USER_A_ID,
            f"40000000-0000-4000-8000-{i:012d}",
            f"dataset_{i:02d}.csv",
            created_at=datetime.now(timezone.utc) - timedelta(days=i),
        )

    response = client.get("/api/datasets")

    assert response.status_code == 200
    data = response.json()
    assert len(data["items"]) == 20  # Default page_size
    assert data["page"] == 1
    assert data["page_size"] == 20
    assert data["total"] == 25


def test_list_datasets_pagination_custom(dataset_list_api: DatasetListAPIState) -> None:
    """Test pagination with custom page and page_size."""
    # Add 15 datasets
    for i in range(15):
        dataset_list_api.add_dataset(
            USER_A_ID,
            f"50000000-0000-4000-8000-{i:012d}",
            f"dataset_{i:02d}.csv",
            created_at=datetime.now(timezone.utc) - timedelta(days=i),
        )

    # Get page 2 with page_size 5
    response = client.get("/api/datasets?page=2&page_size=5")

    assert response.status_code == 200
    data = response.json()
    assert len(data["items"]) == 5
    assert data["page"] == 2
    assert data["page_size"] == 5
    assert data["total"] == 15
    # Should skip first 5, return next 5
    assert data["items"][0]["filename"] == "dataset_05.csv"
    assert data["items"][4]["filename"] == "dataset_09.csv"


def test_list_datasets_pagination_last_page(dataset_list_api: DatasetListAPIState) -> None:
    """Test pagination on last partial page."""
    # Add 23 datasets
    for i in range(23):
        dataset_list_api.add_dataset(
            USER_A_ID,
            f"60000000-0000-4000-8000-{i:012d}",
            f"dataset_{i:02d}.csv",
        )

    # Get page 3 with page_size 10 (should return 3 items)
    response = client.get("/api/datasets?page=3&page_size=10")

    assert response.status_code == 200
    data = response.json()
    assert len(data["items"]) == 3
    assert data["total"] == 23


def test_list_datasets_invalid_page(dataset_list_api: DatasetListAPIState) -> None:
    """Test that invalid page numbers are rejected."""
    response = client.get("/api/datasets?page=0")
    assert response.status_code == 422


def test_list_datasets_invalid_page_size(dataset_list_api: DatasetListAPIState) -> None:
    """Test that invalid page_size is rejected."""
    # Too small
    response = client.get("/api/datasets?page_size=0")
    assert response.status_code == 422

    # Too large
    response = client.get("/api/datasets?page_size=101")
    assert response.status_code == 422


def test_list_datasets_excessive_offset(dataset_list_api: DatasetListAPIState) -> None:
    """Test that excessive pagination offset is rejected."""
    # This would result in offset > 10000
    response = client.get("/api/datasets?page=1001&page_size=100")

    assert response.status_code == 422
    assert "Invalid pagination parameters" in response.json()["detail"]


def test_list_datasets_no_internal_paths(dataset_list_api: DatasetListAPIState) -> None:
    """Test that response does not expose internal storage paths."""
    dataset_id = "70000000-0000-4000-8000-000000000001"
    dataset_list_api.add_dataset(
        user_id=USER_A_ID,
        dataset_id=dataset_id,
        filename="secure_data.csv",
    )

    response = client.get("/api/datasets")

    assert response.status_code == 200
    data = response.json()
    item = data["items"][0]

    # Should not contain stored_filename or any path information
    assert "stored_filename" not in item
    assert "path" not in item
    assert "/" not in item["filename"]
    assert "\\" not in item["filename"]


def test_list_datasets_database_error(dataset_list_api: DatasetListAPIState) -> None:
    """Test handling of database errors."""
    from pymongo.errors import PyMongoError

    # Inject database error
    dataset_list_api.collection.query_error = PyMongoError("Connection lost")

    response = client.get("/api/datasets")

    assert response.status_code == 503
    assert "temporarily unavailable" in response.json()["detail"].lower()
