import logging

from fastapi import APIRouter, Depends, HTTPException
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.api.dependencies.auth import get_current_user
from app.core.database import USERS_COLLECTION, get_database
from app.core.tokens import JWTConfigurationError
from app.models.user import UserPublic
from app.schemas.auth import LoginResponse, UserLoginRequest, UserRegistrationRequest
from app.services.auth_service import (
    EmailAlreadyRegisteredError,
    InvalidCredentialsError,
    login_user,
    register_user,
)

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/me", response_model=UserPublic)
def current_user(
    user: UserPublic = Depends(get_current_user),
) -> UserPublic:
    return user


@router.post(
    "/register",
    status_code=201,
    response_model=UserPublic,
)
def register(
    registration: UserRegistrationRequest,
    database: Database = Depends(get_database),
) -> UserPublic:
    try:
        return register_user(
            registration,
            database[USERS_COLLECTION],
        )
    except EmailAlreadyRegisteredError:
        raise HTTPException(
            status_code=409,
            detail="An account with this email is already registered.",
        ) from None
    except PyMongoError:
        logger.error("User registration failed due to a database error.")
        raise HTTPException(
            status_code=500,
            detail="Registration could not be completed.",
        ) from None
    except Exception:
        logger.error("Unexpected user registration failure.")
        raise HTTPException(
            status_code=500,
            detail="Registration could not be completed.",
        ) from None


@router.post("/login", response_model=LoginResponse)
def login(
    credentials: UserLoginRequest,
    database: Database = Depends(get_database),
) -> LoginResponse:
    try:
        return login_user(
            credentials,
            database[USERS_COLLECTION],
        )
    except InvalidCredentialsError:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password.",
        ) from None
    except JWTConfigurationError:
        logger.error("Login failed because token configuration is unavailable.")
        raise HTTPException(
            status_code=500,
            detail="Login could not be completed.",
        ) from None
    except PyMongoError:
        logger.error("User login failed due to a database error.")
        raise HTTPException(
            status_code=500,
            detail="Login could not be completed.",
        ) from None
    except Exception:
        logger.error("Unexpected user login failure.")
        raise HTTPException(
            status_code=500,
            detail="Login could not be completed.",
        ) from None
