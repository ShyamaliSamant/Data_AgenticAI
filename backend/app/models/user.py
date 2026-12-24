from datetime import datetime, timezone
from uuid import uuid4

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    SecretStr,
    field_validator,
)


def normalize_email_address(value: object) -> object:
    return value.strip().lower() if isinstance(value, str) else value


class UserDocument(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()), alias="_id")
    name: str = Field(min_length=1)
    email: EmailStr
    hashed_password: SecretStr = Field(repr=False)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    is_active: bool = True

    model_config = ConfigDict(populate_by_name=True, extra="forbid")

    @field_validator("name", mode="before")
    @classmethod
    def normalize_name(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: object) -> object:
        return normalize_email_address(value)

    @field_validator("hashed_password")
    @classmethod
    def require_nonempty_hash(cls, value: SecretStr) -> SecretStr:
        if not value.get_secret_value():
            raise ValueError("hashed_password must not be empty.")
        return value

    def to_mongo_document(self) -> dict[str, object]:
        document = self.model_dump(mode="python", by_alias=True)
        document["email"] = str(self.email)
        document["hashed_password"] = self.hashed_password.get_secret_value()
        return document


class UserPublic(BaseModel):
    id: str
    name: str
    email: EmailStr
    created_at: datetime
    updated_at: datetime
    is_active: bool

    model_config = ConfigDict(from_attributes=True)
