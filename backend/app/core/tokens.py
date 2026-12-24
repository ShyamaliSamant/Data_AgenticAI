from datetime import datetime, timedelta, timezone
from typing import Any

import jwt

from app.core.config import JWT_ALLOWED_ALGORITHMS, settings

MINIMUM_JWT_SECRET_BYTES = 32


class JWTConfigurationError(Exception):
    pass


class InvalidAccessTokenError(Exception):
    pass


def _jwt_configuration() -> tuple[str, str, int]:
    if settings.jwt_secret is None:
        raise JWTConfigurationError("JWT configuration is missing or insecure.")

    secret = settings.jwt_secret.get_secret_value()
    if (
        len(secret.encode("utf-8")) < MINIMUM_JWT_SECRET_BYTES
        or len(set(secret)) < 8
        or settings.jwt_algorithm not in JWT_ALLOWED_ALGORITHMS
        or settings.jwt_access_token_expiry_minutes <= 0
    ):
        raise JWTConfigurationError("JWT configuration is missing or insecure.")

    return (
        secret,
        settings.jwt_algorithm,
        settings.jwt_access_token_expiry_minutes,
    )


def create_access_token(subject: str) -> tuple[str, int]:
    secret, algorithm, expiry_minutes = _jwt_configuration()
    issued_at = datetime.now(timezone.utc)
    expires_at = issued_at + timedelta(minutes=expiry_minutes)
    token = jwt.encode(
        {
            "sub": subject,
            "iat": issued_at,
            "exp": expires_at,
        },
        secret,
        algorithm=algorithm,
    )
    return token, expiry_minutes * 60


def decode_access_token(encoded_token: str) -> dict[str, Any]:
    secret, algorithm, _ = _jwt_configuration()
    try:
        claims = jwt.decode(
            encoded_token,
            secret,
            algorithms=[algorithm],
            options={"require": ["sub", "iat", "exp"]},
        )
    except jwt.PyJWTError:
        raise InvalidAccessTokenError from None

    if not isinstance(claims.get("sub"), str) or not claims["sub"]:
        raise InvalidAccessTokenError
    return claims
