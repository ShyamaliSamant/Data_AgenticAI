from uuid import UUID

from fastapi import Depends, HTTPException
from pydantic import ValidationError
from pymongo.database import Database
from pymongo.errors import PyMongoError

from app.api.dependencies.auth import get_current_user
from app.core.database import DATASETS_COLLECTION, get_database
from app.models.dataset import DatasetDocument
from app.models.user import UserPublic


def get_owned_dataset(
    upload_id: str,
    current_user: UserPublic = Depends(get_current_user),
    database: Database = Depends(get_database),
) -> DatasetDocument:
    try:
        dataset_id = str(UUID(upload_id))
    except (AttributeError, TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Invalid upload ID.") from None

    if dataset_id != upload_id.lower():
        raise HTTPException(status_code=400, detail="Invalid upload ID.")

    try:
        dataset_document = database[DATASETS_COLLECTION].find_one(
            {
                "dataset_id": dataset_id,
                "user_id": current_user.id,
            }
        )
    except PyMongoError:
        raise HTTPException(
            status_code=503,
            detail="Database is temporarily unavailable.",
        ) from None

    if dataset_document is None:
        raise HTTPException(
            status_code=404,
            detail="Uploaded dataset was not found.",
        )

    try:
        return DatasetDocument.model_validate(dataset_document)
    except ValidationError:
        raise HTTPException(
            status_code=404,
            detail="Uploaded dataset was not found.",
        ) from None
