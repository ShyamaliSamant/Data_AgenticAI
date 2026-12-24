import math
import zipfile
from collections.abc import Iterable
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any, Literal
from xml.etree import ElementTree

import numpy as np
import pandas as pd
from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException

from app.models.dataset import DatasetDocument
from app.services.upload_storage import StoredDataset, resolve_dataset_file

MAX_PROCESSING_ROWS = 100_000
MAX_PROCESSING_COLUMNS = 200
MAX_XLSX_UNCOMPRESSED_SIZE = 100 * 1024 * 1024
MAX_XLSX_COMPRESSION_RATIO = 100
PREVIEW_ROWS = 10


class DatasetProcessingError(Exception):
    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def detect_file_format(path: Path) -> Literal["csv", "xlsx"]:
    extension = path.suffix.lower()
    if extension == ".csv":
        return "csv"
    if extension == ".xlsx":
        return "xlsx"
    raise DatasetProcessingError(400, "Unsupported dataset format.")


def inspect_xlsx_archive(path: Path) -> None:
    try:
        with zipfile.ZipFile(path) as archive:
            uncompressed_size = 0
            for entry in archive.infolist():
                if entry.flag_bits & 0x1:
                    raise DatasetProcessingError(400, "Encrypted workbooks are not supported.")

                uncompressed_size += entry.file_size
                if uncompressed_size > MAX_XLSX_UNCOMPRESSED_SIZE:
                    raise DatasetProcessingError(
                        413,
                        "Workbook expands beyond the 100 MiB processing limit.",
                    )

                if entry.file_size and (
                    entry.compress_size == 0
                    or entry.file_size / entry.compress_size > MAX_XLSX_COMPRESSION_RATIO
                ):
                    raise DatasetProcessingError(
                        413,
                        "Workbook compression ratio exceeds the processing limit.",
                    )
    except DatasetProcessingError:
        raise
    except (zipfile.BadZipFile, OSError, ValueError) as error:
        raise DatasetProcessingError(400, "XLSX file is malformed or corrupted.") from error


def load_csv_dataset(path: Path) -> pd.DataFrame:
    try:
        header = pd.read_csv(
            path,
            encoding="utf-8-sig",
            nrows=0,
            on_bad_lines="error",
        )
        if len(header.columns) > MAX_PROCESSING_COLUMNS:
            raise DatasetProcessingError(
                413,
                f"Dataset exceeds the {MAX_PROCESSING_COLUMNS}-column processing limit.",
            )

        dataset = pd.read_csv(
            path,
            encoding="utf-8-sig",
            nrows=MAX_PROCESSING_ROWS + 1,
            on_bad_lines="error",
            low_memory=False,
        )
    except DatasetProcessingError:
        raise
    except (
        pd.errors.EmptyDataError,
        pd.errors.ParserError,
        UnicodeDecodeError,
        ValueError,
        OverflowError,
    ) as error:
        raise DatasetProcessingError(400, "CSV file is malformed or invalid.") from error

    validate_dataset_shape(dataset)
    return dataset


def load_xlsx_dataset(path: Path) -> pd.DataFrame:
    inspect_xlsx_archive(path)
    workbook = None
    try:
        workbook = load_workbook(path, read_only=True, data_only=True)
        if not workbook.worksheets:
            raise DatasetProcessingError(
                422,
                "Workbook does not contain a readable worksheet.",
            )

        worksheet = workbook.worksheets[0]
        if worksheet.max_column and worksheet.max_column > MAX_PROCESSING_COLUMNS:
            raise DatasetProcessingError(
                413,
                f"Dataset exceeds the {MAX_PROCESSING_COLUMNS}-column processing limit.",
            )
        if worksheet.max_row and worksheet.max_row > MAX_PROCESSING_ROWS + 1:
            raise DatasetProcessingError(
                413,
                f"Dataset exceeds the {MAX_PROCESSING_ROWS}-row processing limit.",
            )
        workbook.close()
        workbook = None

        dataset = pd.read_excel(
            path,
            sheet_name=0,
            nrows=MAX_PROCESSING_ROWS + 1,
            engine="openpyxl",
            engine_kwargs={"read_only": True, "data_only": True},
        )
    except DatasetProcessingError:
        raise
    except (
        InvalidFileException,
        OSError,
        ValueError,
        KeyError,
        IndexError,
        AttributeError,
        TypeError,
        EOFError,
        ElementTree.ParseError,
        zipfile.BadZipFile,
    ) as error:
        raise DatasetProcessingError(400, "XLSX file is malformed or invalid.") from error
    finally:
        if workbook is not None:
            workbook.close()

    validate_dataset_shape(dataset)
    return dataset


def validate_dataset_shape(dataset: pd.DataFrame) -> None:
    if len(dataset.index) > MAX_PROCESSING_ROWS:
        raise DatasetProcessingError(
            413,
            f"Dataset exceeds the {MAX_PROCESSING_ROWS}-row processing limit.",
        )
    if len(dataset.columns) > MAX_PROCESSING_COLUMNS:
        raise DatasetProcessingError(
            413,
            f"Dataset exceeds the {MAX_PROCESSING_COLUMNS}-column processing limit.",
        )


def build_dataset_profile(
    upload_id: str,
    filename: str,
    file_type: str,
    dataset: pd.DataFrame,
    *,
    include_preview: bool = True,
) -> dict[str, Any]:
    row_count, column_count = dataset.shape
    columns = []
    numeric_columns = []
    categorical_columns = []
    column_names = make_unique_column_names(dataset.columns)

    for index, name in enumerate(column_names):
        series = dataset.iloc[:, index]
        missing_count = int(series.isna().sum())
        category = (
            "numeric"
            if pd.api.types.is_numeric_dtype(series.dtype)
            and not pd.api.types.is_bool_dtype(series.dtype)
            else "categorical"
        )
        columns.append(
            {
                "name": name,
                "dtype": str(series.dtype),
                "missing_count": missing_count,
                "missing_percentage": (
                    round(missing_count / row_count * 100, 2) if row_count else 0.0
                ),
                "unique_count": int(series.nunique(dropna=True)),
                "category": category,
            }
        )
        if category == "numeric":
            numeric_columns.append(name)
        else:
            categorical_columns.append(name)

    duplicate_rows = int(dataset.duplicated().sum())
    preview = (
        [
            {
                name: json_safe_value(value)
                for name, value in zip(column_names, row)
            }
            for row in dataset.head(PREVIEW_ROWS).itertuples(index=False, name=None)
        ]
        if include_preview
        else []
    )

    return {
        "upload_id": upload_id,
        "filename": filename,
        "file_type": file_type,
        "shape": {"rows": row_count, "columns": column_count},
        "preview": preview,
        "columns": columns,
        "quality": {
            "total_missing_values": sum(column["missing_count"] for column in columns),
            "duplicate_rows": duplicate_rows,
            "duplicate_percentage": (
                round(duplicate_rows / row_count * 100, 2) if row_count else 0.0
            ),
        },
        "numeric_columns": numeric_columns,
        "categorical_columns": categorical_columns,
    }


def make_unique_column_names(column_names: Iterable[Any]) -> list[str]:
    unique_names = []
    seen: set[str] = set()
    for column_name in column_names:
        base_name = str(column_name)
        candidate = base_name
        suffix = 1
        while candidate in seen:
            candidate = f"{base_name}.{suffix}"
            suffix += 1
        seen.add(candidate)
        unique_names.append(candidate)
    return unique_names


def json_safe_value(value: Any) -> Any:
    if value is None:
        return None

    missing = pd.isna(value)
    if isinstance(missing, (bool, np.bool_)) and missing:
        return None

    if isinstance(value, (pd.Timestamp, datetime, date)):
        return value.isoformat()
    if isinstance(value, pd.Timedelta):
        return value.isoformat()
    if isinstance(value, timedelta):
        return str(value)
    if isinstance(value, np.generic):
        return json_safe_value(value.item())
    if isinstance(value, Decimal):
        return json_safe_value(float(value))
    if isinstance(value, float) and not math.isfinite(value):
        return None
    return value


def load_uploaded_dataset(
    dataset_record: DatasetDocument,
) -> tuple[StoredDataset, pd.DataFrame]:
    stored_dataset = resolve_dataset_file(dataset_record)

    file_type = detect_file_format(stored_dataset.path)
    if file_type != stored_dataset.file_type:
        raise DatasetProcessingError(400, "Stored dataset metadata is invalid.")

    dataset = (
        load_csv_dataset(stored_dataset.path)
        if file_type == "csv"
        else load_xlsx_dataset(stored_dataset.path)
    )

    return stored_dataset, dataset


def profile_uploaded_dataset(dataset_record: DatasetDocument) -> dict[str, Any]:
    stored_dataset, dataset = load_uploaded_dataset(dataset_record)
    return build_dataset_profile(
        upload_id=stored_dataset.upload_id,
        filename=stored_dataset.filename,
        file_type=stored_dataset.file_type,
        dataset=dataset,
    )
