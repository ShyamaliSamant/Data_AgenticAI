from uuid import UUID

from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from pydantic import ValidationError
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.core.database import USERS_COLLECTION, get_database
from app.core.tokens import (
    InvalidAccessTokenError,
    JWTConfigurationError,
    decode_access_token,
)
from app.models.user import UserDocument, UserPublic

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/api/auth/login",
    auto_error=False,
)


def _unauthorized() -> HTTPException:
    return HTTPException(
        status_code=401,
        detail="Could not validate credentials.",
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_bearer_token(token: str | None = Depends(oauth2_scheme)) -> str:
    if token is None:
        raise _unauthorized()
    return token


def get_current_user(
    token: str = Depends(get_bearer_token),
    database: Database = Depends(get_database),
) -> UserPublic:
    try:
        claims = decode_access_token(token)
    except InvalidAccessTokenError:
        raise _unauthorized() from None
    except JWTConfigurationError:
        raise HTTPException(
            status_code=500,
            detail="Authentication could not be completed.",
        ) from None

    try:
        subject = str(UUID(claims["sub"]))
    except (KeyError, ValueError):
        raise _unauthorized() from None

    try:
        user_document = database[USERS_COLLECTION].find_one({"_id": subject})
    except PyMongoError:
        raise HTTPException(
            status_code=503,
            detail="Database is temporarily unavailable.",
        ) from None

    if user_document is None:
        raise _unauthorized()

    try:
        user = UserDocument.model_validate(user_document)
    except ValidationError:
        raise _unauthorized() from None

    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="Inactive user.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return UserPublic.model_validate(user)
