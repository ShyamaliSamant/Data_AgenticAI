from datetime import datetime, timezone
from typing import Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class DatasetDocument(BaseModel):
    dataset_id: str = Field(default_factory=lambda: str(uuid4()))
    user_id: str
    original_filename: str
    stored_filename: str
    file_type: Literal["csv", "xlsx"]
    file_size: int = Field(gt=0)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="before")
    @classmethod
    def populate_dataset_id_from_mongo_id(cls, value: object) -> object:
        if isinstance(value, dict) and "_id" in value:
            value = dict(value)
            value.setdefault("dataset_id", value["_id"])
            value.pop("_id")
        return value

    @field_validator("dataset_id", "user_id")
    @classmethod
    def validate_uuid(cls, value: str) -> str:
        normalized = str(UUID(value))
        if normalized != value.lower():
            raise ValueError("Identifier must be a UUID.")
        return normalized

    @model_validator(mode="after")
    def validate_storage_filename(self) -> "DatasetDocument":
        if self.stored_filename != f"{self.dataset_id}.{self.file_type}":
            raise ValueError("Stored filename must match the dataset identifier.")
        return self

    def to_mongo_document(self) -> dict[str, object]:
        document = self.model_dump(mode="python")
        document["_id"] = self.dataset_id
        return document
