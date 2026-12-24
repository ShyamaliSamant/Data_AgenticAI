from datetime import timezone

import pytest
from bson import BSON
from pydantic import ValidationError

from app.models.user import UserDocument, UserPublic


def build_user(**overrides: object) -> UserDocument:
    values: dict[str, object] = {
        "name": "Ada Lovelace",
        "email": "Ada.Lovelace@Example.COM",
        "hashed_password": "stored-password-hash",
    }
    values.update(overrides)
    return UserDocument.model_validate(values)


@pytest.mark.parametrize("missing_field", ["name", "email", "hashed_password"])
def test_required_user_fields(missing_field: str) -> None:
    values = {
        "name": "Ada Lovelace",
        "email": "ada@example.com",
        "hashed_password": "stored-password-hash",
    }
    del values[missing_field]

    with pytest.raises(ValidationError):
        UserDocument.model_validate(values)


def test_user_email_is_validated_and_normalized() -> None:
    user = build_user()

    assert user.email == "ada.lovelace@example.com"


def test_invalid_user_email_is_rejected() -> None:
    with pytest.raises(ValidationError):
        build_user(email="not-an-email")


def test_user_defaults_and_identifiers() -> None:
    first = build_user()
    second = build_user()

    assert first.is_active is True
    assert first.id != second.id
    assert first.created_at.tzinfo == timezone.utc
    assert first.updated_at.tzinfo == timezone.utc


def test_user_requires_a_hash_and_rejects_plaintext_password_field() -> None:
    user = build_user()

    assert user.hashed_password.get_secret_value() == "stored-password-hash"
    assert "stored-password-hash" not in repr(user)
    with pytest.raises(ValidationError):
        build_user(password="plaintext-password")


def test_public_user_model_does_not_expose_password_hash() -> None:
    public_user = UserPublic.model_validate(build_user())
    public_fields = public_user.model_dump()

    assert set(public_fields) == {
        "id",
        "name",
        "email",
        "created_at",
        "updated_at",
        "is_active",
    }
    assert "hashed_password" not in public_fields
    assert "stored-password-hash" not in public_user.model_dump_json()


def test_user_document_serializes_to_bson_with_hash_as_string() -> None:
    user = build_user()

    document = user.to_mongo_document()
    encoded = BSON.encode(document)
    decoded = BSON(encoded).decode()

    assert document["_id"] == user.id
    assert isinstance(document["hashed_password"], str)
    assert document["hashed_password"] == "stored-password-hash"
    assert decoded["hashed_password"] == "stored-password-hash"
