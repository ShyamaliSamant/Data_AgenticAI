from concurrent.futures import ThreadPoolExecutor
from threading import Lock
from unittest.mock import MagicMock

import pytest
from pydantic import SecretStr
from pymongo.errors import DuplicateKeyError

from app.core.security import hash_password, verify_password
from app.models.user import UserDocument
from app.schemas.auth import UserLoginRequest, UserRegistrationRequest
from app.services import auth_service
from app.services.auth_service import (
    EmailAlreadyRegisteredError,
    InvalidCredentialsError,
    login_user,
    register_user,
)


def build_registration(
    *,
    email: str = "ada@example.com",
    password: str = "correct-horse-battery",
) -> UserRegistrationRequest:
    return UserRegistrationRequest(
        name="Ada Lovelace",
        email=email,
        password=SecretStr(password),
    )


def build_login(
    *,
    email: str = "ada@example.com",
    password: str = "correct-horse-battery",
) -> UserLoginRequest:
    return UserLoginRequest(email=email, password=SecretStr(password))


def build_user_document(*, active: bool = True) -> dict[str, object]:
    user = UserDocument(
        _id="00000000-0000-4000-8000-000000000001",
        name="Ada Lovelace",
        email="ada@example.com",
        hashed_password="argon2id-test-hash",
        is_active=active,
    )
    return user.to_mongo_document()


def test_registration_validates_password_length_boundaries() -> None:
    shortest = build_registration(password="12345678")
    longest = build_registration(password="p" * 128)

    assert len(shortest.password.get_secret_value()) == 8
    assert len(longest.password.get_secret_value()) == 128


def test_login_preserves_password_whitespace() -> None:
    password = "  correct-horse-battery  "

    login = build_login(password=password)

    assert login.password.get_secret_value() == password


def test_password_hashing_uses_argon2id_and_verifies_with_random_salts() -> None:
    password = "correct-horse-battery"

    first_hash = hash_password(password)
    second_hash = hash_password(password)

    assert first_hash.startswith("$argon2id$")
    assert second_hash.startswith("$argon2id$")
    assert first_hash != password
    assert second_hash != password
    assert first_hash != second_hash
    assert verify_password(password, first_hash)
    assert verify_password(password, second_hash)
    assert not verify_password("incorrect-password", first_hash)
    assert not verify_password(password, "not-an-argon2-hash")


def test_registration_inserts_bson_document_from_user_serializer(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    collection = MagicMock()
    serialization_calls: list[UserDocument] = []
    serialize = UserDocument.to_mongo_document

    def serialize_spy(user: UserDocument) -> dict[str, object]:
        serialization_calls.append(user)
        return serialize(user)

    monkeypatch.setattr(auth_service, "hash_password", lambda _: "argon2id-test-hash")
    monkeypatch.setattr(UserDocument, "to_mongo_document", serialize_spy)

    result = register_user(build_registration(), collection)

    inserted_document = collection.insert_one.call_args.args[0]
    assert len(serialization_calls) == 1
    assert isinstance(inserted_document["hashed_password"], str)
    assert inserted_document["hashed_password"] == "argon2id-test-hash"
    assert result.email == "ada@example.com"
    assert "hashed_password" not in result.model_dump()


def test_duplicate_key_error_becomes_domain_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    collection = MagicMock()
    collection.insert_one.side_effect = DuplicateKeyError("private duplicate details")
    monkeypatch.setattr(auth_service, "hash_password", lambda _: "argon2id-test-hash")

    with pytest.raises(EmailAlreadyRegisteredError):
        register_user(build_registration(), collection)

    collection.insert_one.assert_called_once()


def test_two_registrations_with_same_password_get_distinct_hashes() -> None:
    collection = MagicMock()
    password = "correct-horse-battery"

    register_user(
        build_registration(email="first@example.com", password=password),
        collection,
    )
    register_user(
        build_registration(email="second@example.com", password=password),
        collection,
    )

    first_hash = collection.insert_one.call_args_list[0].args[0]["hashed_password"]
    second_hash = collection.insert_one.call_args_list[1].args[0]["hashed_password"]
    assert first_hash != second_hash
    assert verify_password(password, first_hash)
    assert verify_password(password, second_hash)


def test_simultaneous_duplicate_registrations_use_unique_index_race_path(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    collection = MagicMock()
    insert_lock = Lock()
    stored_emails: set[str] = set()

    def atomic_insert(document: dict[str, object]) -> None:
        email = str(document["email"])
        with insert_lock:
            if email in stored_emails:
                raise DuplicateKeyError("duplicate email index")
            stored_emails.add(email)

    collection.insert_one.side_effect = atomic_insert
    monkeypatch.setattr(auth_service, "hash_password", lambda _: "argon2id-test-hash")
    registration = build_registration(email="race@example.com")

    with ThreadPoolExecutor(max_workers=2) as executor:
        attempts = [
            executor.submit(register_user, registration, collection)
            for _ in range(2)
        ]

    successes = 0
    duplicates = 0
    for attempt in attempts:
        try:
            attempt.result()
            successes += 1
        except EmailAlreadyRegisteredError:
            duplicates += 1

    assert successes == 1
    assert duplicates == 1
    assert stored_emails == {"race@example.com"}


def test_login_uses_normalized_email_and_returns_public_user(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    collection = MagicMock()
    collection.find_one.return_value = build_user_document()
    verified_credentials: list[tuple[str, str]] = []
    monkeypatch.setattr(
        auth_service,
        "verify_password",
        lambda password, encoded_hash: (
            verified_credentials.append((password, encoded_hash)) or True
        ),
    )
    monkeypatch.setattr(
        auth_service,
        "create_access_token",
        lambda subject: ("safe-test-token", 900),
    )

    result = login_user(
        build_login(email="  ADA@EXAMPLE.COM  "),
        collection,
    )

    collection.find_one.assert_called_once_with({"email": "ada@example.com"})
    assert verified_credentials == [("correct-horse-battery", "argon2id-test-hash")]
    assert result.access_token == "safe-test-token"
    assert result.token_type == "bearer"
    assert result.expires_in == 900
    assert result.user.email == "ada@example.com"
    assert "hashed_password" not in result.model_dump()


@pytest.mark.parametrize(
    ("user_document", "password_verifies", "login_password"),
    [
        (None, False, "correct-horse-battery"),
        (build_user_document(), False, "incorrect-password"),
        (build_user_document(active=False), True, "correct-horse-battery"),
    ],
)
def test_login_rejects_unknown_wrong_or_inactive_user(
    monkeypatch: pytest.MonkeyPatch,
    user_document: dict[str, object] | None,
    password_verifies: bool,
    login_password: str,
) -> None:
    collection = MagicMock()
    collection.find_one.return_value = user_document
    monkeypatch.setattr(
        auth_service,
        "verify_password",
        lambda *_: password_verifies,
    )

    with pytest.raises(InvalidCredentialsError):
        login_user(build_login(password=login_password), collection)
