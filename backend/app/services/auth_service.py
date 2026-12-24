from pymongo.collection import Collection
from pymongo.errors import DuplicateKeyError

from app.core.security import hash_password, verify_password
from app.core.tokens import create_access_token
from app.models.user import UserDocument, UserPublic
from app.schemas.auth import LoginResponse, UserLoginRequest, UserRegistrationRequest


class EmailAlreadyRegisteredError(Exception):
    pass


class InvalidCredentialsError(Exception):
    pass


def register_user(
    registration: UserRegistrationRequest,
    users_collection: Collection,
) -> UserPublic:
    user = UserDocument(
        name=registration.name,
        email=registration.email,
        hashed_password=hash_password(
            registration.password.get_secret_value()
        ),
    )
    try:
        users_collection.insert_one(user.to_mongo_document())
    except DuplicateKeyError as error:
        raise EmailAlreadyRegisteredError from error

    return UserPublic.model_validate(user)


def login_user(
    login: UserLoginRequest,
    users_collection: Collection,
) -> LoginResponse:
    user_document = users_collection.find_one({"email": str(login.email)})
    if user_document is None:
        # Match the Argon2 work for known accounts to reduce timing-based enumeration.
        hash_password("login timing equalization")
        raise InvalidCredentialsError

    user = UserDocument.model_validate(user_document)
    if not verify_password(
        login.password.get_secret_value(),
        user.hashed_password.get_secret_value(),
    ):
        raise InvalidCredentialsError
    if not user.is_active:
        raise InvalidCredentialsError

    access_token, expires_in = create_access_token(user.id)
    return LoginResponse(
        access_token=access_token,
        expires_in=expires_in,
        user=UserPublic.model_validate(user),
    )
