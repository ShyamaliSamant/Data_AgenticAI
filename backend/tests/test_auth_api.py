from collections.abc import Iterator
from datetime import datetime, timedelta, timezone
import secrets
from unittest.mock import MagicMock

import jwt
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.core import tokens
from app.core.config import Settings
from app.core.database import get_database
from app.core.security import hash_password, verify_password
from app.core.tokens import create_access_token, decode_access_token
from app.models.user import UserDocument
from app.main import app


@pytest.fixture
def registration_client() -> Iterator[tuple[TestClient, MagicMock]]:
    collection = MagicMock()
    database = MagicMock()
    database.__getitem__.return_value = collection
    previous_overrides = app.dependency_overrides.copy()
    app.dependency_overrides[get_database] = lambda: database
    client = TestClient(app, raise_server_exceptions=False)

    try:
        yield client, collection
    finally:
        client.close()
        app.dependency_overrides.clear()
        app.dependency_overrides.update(previous_overrides)


def valid_request(**overrides: str) -> dict[str, str]:
    request = {
        "name": "  Ada Lovelace  ",
        "email": "  Ada.Lovelace@Example.COM  ",
        "password": "correct-horse-battery",
    }
    request.update(overrides)
    return request


def stored_user_document(
    *,
    password: str = "correct-horse-battery",
    active: bool = True,
) -> dict[str, object]:
    user = UserDocument(
        _id="00000000-0000-4000-8000-000000000001",
        name="Ada Lovelace",
        email="ada.lovelace@example.com",
        hashed_password=hash_password(password),
        is_active=active,
    )
    return user.to_mongo_document()


def configure_jwt(monkeypatch: pytest.MonkeyPatch) -> str:
    secret = secrets.token_urlsafe(48)
    monkeypatch.setattr(
        tokens,
        "settings",
        Settings(jwt_secret=secret),
    )
    return secret


def encode_test_token(secret: str, claims: dict[str, object]) -> str:
    return jwt.encode(claims, secret, algorithm="HS256")


def test_registration_returns_public_user_and_stores_password_hash(
    registration_client: tuple[TestClient, MagicMock],
) -> None:
    client, collection = registration_client
    password = "correct-horse-battery"

    response = client.post(
        "/api/auth/register",
        json=valid_request(password=password),
    )

    assert response.status_code == 201
    body = response.json()
    assert set(body) == {
        "id",
        "name",
        "email",
        "created_at",
        "updated_at",
        "is_active",
    }
    assert body["name"] == "Ada Lovelace"
    assert body["email"] == "ada.lovelace@example.com"
    assert body["is_active"] is True
    assert password not in response.text
    assert "hashed_password" not in body

    inserted_document = collection.insert_one.call_args.args[0]
    stored_hash = inserted_document["hashed_password"]
    assert isinstance(stored_hash, str)
    assert stored_hash != password
    assert verify_password(password, stored_hash)


@pytest.mark.parametrize(
    ("request_body", "submitted_password"),
    [
        (
            {"email": "ada@example.com", "password": "correct-horse-battery"},
            "correct-horse-battery",
        ),
        (
            {
                "name": "   ",
                "email": "ada@example.com",
                "password": "correct-horse-battery",
            },
            "correct-horse-battery",
        ),
        (
            {
                "name": "Ada",
                "email": "not-an-email",
                "password": "correct-horse-battery",
            },
            "correct-horse-battery",
        ),
        (
            {
                "name": "Ada",
                "email": "ada@example.com",
                "password": "short",
            },
            "short",
        ),
        (
            {
                "name": "Ada",
                "email": "ada@example.com",
                "password": "p" * 129,
            },
            "p" * 129,
        ),
        (
            {
                "name": "A" * 101,
                "email": "ada@example.com",
                "password": "correct-horse-battery",
            },
            "correct-horse-battery",
        ),
    ],
)
def test_invalid_registration_returns_sanitized_422(
    registration_client: tuple[TestClient, MagicMock],
    request_body: dict[str, str],
    submitted_password: str,
) -> None:
    client, collection = registration_client

    response = client.post("/api/auth/register", json=request_body)

    assert response.status_code == 422
    assert submitted_password not in response.text
    assert collection.insert_one.call_count == 0


def test_duplicate_email_returns_safe_409(
    registration_client: tuple[TestClient, MagicMock],
) -> None:
    client, collection = registration_client
    collection.insert_one.side_effect = DuplicateKeyError("private duplicate details")
    password = "correct-horse-battery"

    response = client.post(
        "/api/auth/register",
        json=valid_request(password=password),
    )

    assert response.status_code == 409
    assert response.json() == {
        "detail": "An account with this email is already registered."
    }
    assert password not in response.text
    assert "private duplicate details" not in response.text


def test_database_unavailable_returns_503(
    registration_client: tuple[TestClient, MagicMock],
) -> None:
    client, collection = registration_client

    def unavailable_database() -> None:
        raise HTTPException(
            status_code=503,
            detail="Database is temporarily unavailable.",
        )

    app.dependency_overrides[get_database] = unavailable_database
    password = "correct-horse-battery"
    response = client.post(
        "/api/auth/register",
        json=valid_request(password=password),
    )

    assert response.status_code == 503
    assert response.json() == {
        "detail": "Database is temporarily unavailable."
    }
    assert password not in response.text
    assert collection.insert_one.call_count == 0


@pytest.mark.parametrize(
    "database_error",
    [
        PyMongoError("private database details"),
        RuntimeError("private internal details"),
    ],
)
def test_unexpected_database_errors_return_generic_500(
    registration_client: tuple[TestClient, MagicMock],
    database_error: Exception,
    caplog: pytest.LogCaptureFixture,
) -> None:
    client, collection = registration_client
    collection.insert_one.side_effect = database_error
    password = "correct-horse-battery"

    response = client.post(
        "/api/auth/register",
        json=valid_request(password=password),
    )

    assert response.status_code == 500
    assert response.json() == {"detail": "Registration could not be completed."}
    assert password not in response.text
    assert str(database_error) not in response.text
    assert str(database_error) not in caplog.text


def test_login_returns_access_token_and_safe_user(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    configure_jwt(monkeypatch)
    password = "correct-horse-battery"
    user_document = stored_user_document(password=password)
    stored_hash = user_document["hashed_password"]
    collection.find_one.return_value = user_document

    response = client.post(
        "/api/auth/login",
        json={"email": " ADA.LOVELACE@EXAMPLE.COM ", "password": password},
    )

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"access_token", "token_type", "expires_in", "user"}
    assert body["token_type"] == "bearer"
    assert body["expires_in"] == 900
    assert body["user"]["email"] == "ada.lovelace@example.com"
    assert "hashed_password" not in body["user"]
    assert password not in response.text
    assert stored_hash not in response.text
    claims = decode_access_token(body["access_token"])
    assert set(claims) == {"sub", "iat", "exp"}
    assert claims["sub"] == "00000000-0000-4000-8000-000000000001"


def test_unknown_email_and_wrong_password_have_same_safe_response(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    configure_jwt(monkeypatch)
    password = "correct-horse-battery"
    collection.find_one.return_value = None

    unknown_response = client.post(
        "/api/auth/login",
        json={"email": "missing@example.com", "password": password},
    )

    collection.find_one.return_value = stored_user_document(password=password)
    wrong_response = client.post(
        "/api/auth/login",
        json={"email": "ada.lovelace@example.com", "password": "wrong-password"},
    )

    assert unknown_response.status_code == 401
    assert wrong_response.status_code == 401
    assert unknown_response.json() == wrong_response.json() == {
        "detail": "Invalid email or password."
    }
    assert password not in unknown_response.text
    assert "hashed_password" not in wrong_response.text


def test_inactive_user_receives_same_generic_401(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    configure_jwt(monkeypatch)
    password = "correct-horse-battery"
    collection.find_one.return_value = stored_user_document(
        password=password,
        active=False,
    )

    response = client.post(
        "/api/auth/login",
        json={"email": "ada.lovelace@example.com", "password": password},
    )

    assert response.status_code == 401
    assert response.json() == {"detail": "Invalid email or password."}
    assert password not in response.text


def test_login_validation_does_not_echo_password(
    registration_client: tuple[TestClient, MagicMock],
) -> None:
    client, collection = registration_client
    password = "sensitive-submitted-password"

    response = client.post(
        "/api/auth/login",
        json={"email": "invalid-email", "password": password},
    )

    assert response.status_code == 422
    assert password not in response.text
    assert collection.find_one.call_count == 0


def test_login_without_jwt_configuration_returns_generic_500(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    monkeypatch.setattr(tokens, "settings", Settings(jwt_secret=None))
    password = "correct-horse-battery"
    collection.find_one.return_value = stored_user_document(password=password)

    response = client.post(
        "/api/auth/login",
        json={"email": "ada.lovelace@example.com", "password": password},
    )

    assert response.status_code == 500
    assert response.json() == {"detail": "Login could not be completed."}
    assert password not in response.text
    assert "JWT" not in response.text


def test_login_database_unavailable_returns_503(
    registration_client: tuple[TestClient, MagicMock],
) -> None:
    client, collection = registration_client

    def unavailable_database() -> None:
        raise HTTPException(
            status_code=503,
            detail="Database is temporarily unavailable.",
        )

    app.dependency_overrides[get_database] = unavailable_database
    response = client.post(
        "/api/auth/login",
        json={
            "email": "ada.lovelace@example.com",
            "password": "correct-horse-battery",
        },
    )

    assert response.status_code == 503
    assert response.json() == {
        "detail": "Database is temporarily unavailable."
    }
    assert collection.find_one.call_count == 0


def test_login_unexpected_database_error_is_generic_and_not_logged(
    registration_client: tuple[TestClient, MagicMock],
    caplog: pytest.LogCaptureFixture,
) -> None:
    client, collection = registration_client
    collection.find_one.side_effect = RuntimeError("private database detail")

    response = client.post(
        "/api/auth/login",
        json={
            "email": "ada.lovelace@example.com",
            "password": "correct-horse-battery",
        },
    )

    assert response.status_code == 500
    assert response.json() == {"detail": "Login could not be completed."}
    assert "private database detail" not in response.text
    assert "private database detail" not in caplog.text


def test_current_user_returns_user_for_valid_access_token(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    configure_jwt(monkeypatch)
    collection.find_one.return_value = stored_user_document()
    access_token, _ = create_access_token(
        "00000000-0000-4000-8000-000000000001"
    )

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )

    assert response.status_code == 200
    assert response.json()["id"] == "00000000-0000-4000-8000-000000000001"
    assert response.json()["email"] == "ada.lovelace@example.com"
    assert set(response.json()) == {
        "id",
        "name",
        "email",
        "created_at",
        "updated_at",
        "is_active",
    }
    assert "hashed_password" not in response.text
    assert collection.find_one.call_args.args[0] == {
        "_id": "00000000-0000-4000-8000-000000000001"
    }


def test_current_user_without_authorization_returns_401(
    registration_client: tuple[TestClient, MagicMock],
) -> None:
    client, collection = registration_client

    response = client.get("/api/auth/me")

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    assert response.json() == {"detail": "Could not validate credentials."}
    collection.find_one.assert_not_called()


def test_current_user_rejects_invalid_claims(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    secret = configure_jwt(monkeypatch)
    now = datetime.now(timezone.utc)
    token_with_non_string_subject = encode_test_token(
        secret,
        {"sub": 123, "iat": now, "exp": now + timedelta(minutes=15)},
    )

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token_with_non_string_subject}"},
    )

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    collection.find_one.assert_not_called()


def test_current_user_rejects_malformed_token(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    configure_jwt(monkeypatch)

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": "Bearer not-a-jwt"},
    )

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    collection.find_one.assert_not_called()


def test_current_user_rejects_expired_token(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    secret = configure_jwt(monkeypatch)
    now = datetime.now(timezone.utc)
    expired_token = encode_test_token(
        secret,
        {
            "sub": "00000000-0000-4000-8000-000000000001",
            "iat": now - timedelta(minutes=2),
            "exp": now - timedelta(minutes=1),
        },
    )

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    collection.find_one.assert_not_called()


def test_current_user_rejects_invalid_signature(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    configure_jwt(monkeypatch)
    now = datetime.now(timezone.utc)
    invalid_signature_token = encode_test_token(
        secrets.token_urlsafe(48),
        {
            "sub": "00000000-0000-4000-8000-000000000001",
            "iat": now,
            "exp": now + timedelta(minutes=15),
        },
    )

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {invalid_signature_token}"},
    )

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    collection.find_one.assert_not_called()


def test_current_user_rejects_missing_subject(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    secret = configure_jwt(monkeypatch)
    now = datetime.now(timezone.utc)
    token_without_subject = encode_test_token(
        secret,
        {"iat": now, "exp": now + timedelta(minutes=15)},
    )

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token_without_subject}"},
    )

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    collection.find_one.assert_not_called()


def test_current_user_rejects_invalid_uuid_subject(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    secret = configure_jwt(monkeypatch)
    token_with_invalid_subject, _ = create_access_token("not-a-uuid")

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {token_with_invalid_subject}"},
    )

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"
    collection.find_one.assert_not_called()


def test_current_user_rejects_nonexistent_user(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    configure_jwt(monkeypatch)
    collection.find_one.return_value = None
    access_token, _ = create_access_token(
        "00000000-0000-4000-8000-000000000001"
    )

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )

    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_current_user_rejects_inactive_user(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    configure_jwt(monkeypatch)
    collection.find_one.return_value = stored_user_document(active=False)
    access_token, _ = create_access_token(
        "00000000-0000-4000-8000-000000000001"
    )

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )

    assert response.status_code == 403
    assert response.headers["www-authenticate"] == "Bearer"
    assert "hashed_password" not in response.text


def test_current_user_database_unavailable_returns_generic_503(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    configure_jwt(monkeypatch)
    def unavailable_database() -> None:
        raise HTTPException(
            status_code=503,
            detail="Database is temporarily unavailable.",
        )

    app.dependency_overrides[get_database] = unavailable_database
    access_token, _ = create_access_token(
        "00000000-0000-4000-8000-000000000001"
    )

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )

    assert response.status_code == 503
    assert response.json() == {
        "detail": "Database is temporarily unavailable."
    }
    collection.find_one.assert_not_called()


def test_current_user_pymongo_error_returns_generic_503(
    registration_client: tuple[TestClient, MagicMock],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client, collection = registration_client
    configure_jwt(monkeypatch)
    collection.find_one.side_effect = PyMongoError("private database detail")
    access_token, _ = create_access_token(
        "00000000-0000-4000-8000-000000000001"
    )

    response = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {access_token}"},
    )

    assert response.status_code == 503
    assert response.json() == {
        "detail": "Database is temporarily unavailable."
    }
    assert "private database detail" not in response.text
