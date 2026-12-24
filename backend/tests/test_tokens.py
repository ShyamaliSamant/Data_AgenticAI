from datetime import datetime, timedelta, timezone
import secrets

import jwt
import pytest
from pydantic import SecretStr, ValidationError

from app.core import tokens
from app.core.config import Settings
from app.core.tokens import (
    InvalidAccessTokenError,
    JWTConfigurationError,
    create_access_token,
    decode_access_token,
)


def configure_jwt(
    monkeypatch: pytest.MonkeyPatch,
    *,
    secret: str | None = None,
    expiry_minutes: int = 15,
) -> str:
    secret = secret or secrets.token_urlsafe(48)
    monkeypatch.setattr(
        tokens,
        "settings",
        Settings(
            jwt_secret=SecretStr(secret),
            jwt_algorithm="HS256",
            jwt_access_token_expiry_minutes=expiry_minutes,
        ),
    )
    return secret


def test_access_token_has_only_required_claims_and_configured_expiry(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    configure_jwt(monkeypatch, expiry_minutes=15)

    encoded_token, expires_in = create_access_token(
        "00000000-0000-4000-8000-000000000001"
    )
    claims = decode_access_token(encoded_token)

    assert set(claims) == {"sub", "iat", "exp"}
    assert claims["sub"] == "00000000-0000-4000-8000-000000000001"
    assert claims["exp"] - claims["iat"] == 15 * 60
    assert expires_in == 15 * 60


def test_access_token_configuration_must_be_present_and_strong(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(tokens, "settings", Settings(jwt_secret=None))

    with pytest.raises(JWTConfigurationError):
        create_access_token("00000000-0000-4000-8000-000000000001")

    monkeypatch.setattr(
        tokens,
        "settings",
        Settings(jwt_secret=SecretStr("x" * 64)),
    )
    with pytest.raises(JWTConfigurationError):
        create_access_token("00000000-0000-4000-8000-000000000001")


def test_access_token_algorithm_is_restricted() -> None:
    with pytest.raises(ValidationError):
        Settings(jwt_algorithm="none")


@pytest.mark.parametrize(
    "token",
    [
        "not-a-jwt",
        "",
    ],
)
def test_malformed_access_tokens_are_rejected(
    monkeypatch: pytest.MonkeyPatch,
    token: str,
) -> None:
    configure_jwt(monkeypatch)

    with pytest.raises(InvalidAccessTokenError):
        decode_access_token(token)


def test_expired_access_token_is_rejected(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret = configure_jwt(monkeypatch)
    now = datetime.now(timezone.utc)
    expired_token = jwt.encode(
        {
            "sub": "00000000-0000-4000-8000-000000000001",
            "iat": now - timedelta(minutes=2),
            "exp": now - timedelta(minutes=1),
        },
        secret,
        algorithm="HS256",
    )

    with pytest.raises(InvalidAccessTokenError):
        decode_access_token(expired_token)


def test_access_token_with_invalid_signature_is_rejected(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    configure_jwt(monkeypatch)
    invalid_signature_token = jwt.encode(
        {
            "sub": "00000000-0000-4000-8000-000000000001",
            "iat": datetime.now(timezone.utc),
            "exp": datetime.now(timezone.utc) + timedelta(minutes=15),
        },
        secrets.token_urlsafe(48),
        algorithm="HS256",
    )

    with pytest.raises(InvalidAccessTokenError):
        decode_access_token(invalid_signature_token)


def test_access_token_signed_with_unconfigured_algorithm_is_rejected(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret = configure_jwt(monkeypatch)
    token_with_unconfigured_algorithm = jwt.encode(
        {
            "sub": "00000000-0000-4000-8000-000000000001",
            "iat": datetime.now(timezone.utc),
            "exp": datetime.now(timezone.utc) + timedelta(minutes=15),
        },
        secret,
        algorithm="HS512",
    )

    with pytest.raises(InvalidAccessTokenError):
        decode_access_token(token_with_unconfigured_algorithm)


def test_access_token_missing_required_claim_is_rejected(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret = configure_jwt(monkeypatch)
    token_without_expiry = jwt.encode(
        {
            "sub": "00000000-0000-4000-8000-000000000001",
            "iat": datetime.now(timezone.utc),
        },
        secret,
        algorithm="HS256",
    )

    with pytest.raises(InvalidAccessTokenError):
        decode_access_token(token_without_expiry)
