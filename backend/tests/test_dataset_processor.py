import json
from datetime import timedelta
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile
from xml.etree import ElementTree

import numpy as np
import pandas as pd
import pytest
from openpyxl import Workbook

from app.services.dataset_processor import (
    MAX_PROCESSING_COLUMNS,
    MAX_PROCESSING_ROWS,
    DatasetProcessingError,
    build_dataset_profile,
    detect_file_format,
    inspect_xlsx_archive,
    load_csv_dataset,
    load_xlsx_dataset,
    validate_dataset_shape,
)


def test_detect_file_format_uses_supported_suffixes() -> None:
    assert detect_file_format(Path("data.CSV")) == "csv"
    assert detect_file_format(Path("data.xlsx")) == "xlsx"
    with pytest.raises(DatasetProcessingError) as error:
        detect_file_format(Path("data.json"))
    assert error.value.status_code == 400


def test_load_csv_dataset_supports_utf8_bom(tmp_path: Path) -> None:
    csv_path = tmp_path / "bom.csv"
    csv_path.write_bytes("\ufeffname,age\nAmit,25\n".encode("utf-8"))

    dataset = load_csv_dataset(csv_path)

    assert dataset.columns.tolist() == ["name", "age"]
    assert dataset.to_dict(orient="records") == [{"name": "Amit", "age": 25}]


def test_load_csv_dataset_rejects_malformed_rows(tmp_path: Path) -> None:
    csv_path = tmp_path / "malformed.csv"
    csv_path.write_text("a,b\n1,2\n3,4,5\n", encoding="utf-8")

    with pytest.raises(DatasetProcessingError) as error:
        load_csv_dataset(csv_path)

    assert error.value.status_code == 400


def test_load_xlsx_uses_first_sheet_and_does_not_evaluate_formulas(
    tmp_path: Path,
) -> None:
    workbook = Workbook()
    first_sheet = workbook.active
    first_sheet.title = "First"
    first_sheet.append(["calculation", "marker"])
    first_sheet.append(["=1+1", "kept"])
    second_sheet = workbook.create_sheet("Second")
    second_sheet.append(["ignored"])
    second_sheet.append(["value"])
    workbook_path = tmp_path / "formulas.xlsx"
    workbook.save(workbook_path)

    dataset = load_xlsx_dataset(workbook_path)

    assert dataset.columns.tolist() == ["calculation", "marker"]
    assert pd.isna(dataset.iloc[0, 0])
    assert dataset.iloc[0, 1] == "kept"


def test_xlsx_without_worksheets_returns_unprocessable_error(tmp_path: Path) -> None:
    source_path = tmp_path / "source.xlsx"
    workbook_path = tmp_path / "no-worksheets.xlsx"
    Workbook().save(source_path)

    with ZipFile(source_path) as source, ZipFile(
        workbook_path,
        "w",
        ZIP_DEFLATED,
    ) as target:
        for name in source.namelist():
            if name == "xl/worksheets/sheet1.xml":
                continue
            content = source.read(name)
            if name == "xl/workbook.xml":
                root = ElementTree.fromstring(content)
                for parent in root.iter():
                    for child in list(parent):
                        if child.tag.rsplit("}", 1)[-1] == "sheet":
                            parent.remove(child)
                content = ElementTree.tostring(root, encoding="utf-8")
            elif name == "xl/_rels/workbook.xml.rels":
                root = ElementTree.fromstring(content)
                for child in list(root):
                    if child.attrib.get("Type", "").endswith("/worksheet"):
                        root.remove(child)
                content = ElementTree.tostring(root, encoding="utf-8")
            elif name == "[Content_Types].xml":
                root = ElementTree.fromstring(content)
                for child in list(root):
                    if child.attrib.get("PartName") == "/xl/worksheets/sheet1.xml":
                        root.remove(child)
                content = ElementTree.tostring(root, encoding="utf-8")
            target.writestr(name, content)

    with pytest.raises(DatasetProcessingError) as error:
        load_xlsx_dataset(workbook_path)

    assert error.value.status_code == 422


def test_validate_dataset_shape_enforces_row_and_column_limits() -> None:
    too_many_rows = pd.DataFrame({"value": np.zeros(MAX_PROCESSING_ROWS + 1)})
    too_many_columns = pd.DataFrame(
        np.zeros((1, MAX_PROCESSING_COLUMNS + 1))
    )

    with pytest.raises(DatasetProcessingError) as row_error:
        validate_dataset_shape(too_many_rows)
    with pytest.raises(DatasetProcessingError) as column_error:
        validate_dataset_shape(too_many_columns)

    assert row_error.value.status_code == 413
    assert column_error.value.status_code == 413


def test_profile_converts_missing_values_to_json_null() -> None:
    dataset = pd.DataFrame(
        {
            "value": pd.Series(
                [None, np.nan, pd.NaT, pd.NA, 1],
                dtype=object,
            )
        }
    )

    profile = build_dataset_profile(
        upload_id="00000000-0000-4000-8000-000000000001",
        filename="missing.csv",
        file_type="csv",
        dataset=dataset,
    )
    serialized = json.dumps(profile, allow_nan=False)

    assert json.loads(serialized)["preview"] == [
        {"value": None},
        {"value": None},
        {"value": None},
        {"value": None},
        {"value": 1},
    ]
    assert profile["columns"][0]["missing_count"] == 4
    assert profile["quality"]["total_missing_values"] == 4


def test_profile_serializes_dates_and_durations() -> None:
    dataset = pd.DataFrame(
        {
            "date": [pd.Timestamp("2026-01-02T03:04:05")],
            "duration": [timedelta(hours=1)],
        }
    )

    profile = build_dataset_profile(
        upload_id="00000000-0000-4000-8000-000000000001",
        filename="dates.xlsx",
        file_type="xlsx",
        dataset=dataset,
    )

    assert profile["preview"] == [
        {
            "date": "2026-01-02T03:04:05",
            "duration": "P0DT1H0M0S",
        }
    ]
    json.dumps(profile, allow_nan=False)


def test_xlsx_expansion_ratio_is_rejected(tmp_path: Path) -> None:
    workbook_path = tmp_path / "compressed.xlsx"
    with ZipFile(workbook_path, "w", ZIP_DEFLATED) as archive:
        archive.writestr("xl/worksheets/sheet1.xml", "A" * 100_000)

    with pytest.raises(DatasetProcessingError) as error:
        inspect_xlsx_archive(workbook_path)

    assert error.value.status_code == 413
    assert "compression ratio" in error.value.message


def test_profile_preview_is_capped_at_ten_rows() -> None:
    dataset = pd.DataFrame({"value": range(25)})

    profile = build_dataset_profile(
        upload_id="00000000-0000-4000-8000-000000000001",
        filename="rows.csv",
        file_type="csv",
        dataset=dataset,
    )

    assert len(profile["preview"]) == 10
    assert profile["preview"][0] == {"value": 0}
    assert profile["preview"][-1] == {"value": 9}


def test_profile_preserves_values_for_duplicate_column_names() -> None:
    dataset = pd.DataFrame([[1, "Amit"]], columns=["value", "value"])

    profile = build_dataset_profile(
        upload_id="00000000-0000-4000-8000-000000000001",
        filename="duplicate-columns.xlsx",
        file_type="xlsx",
        dataset=dataset,
    )

    assert profile["preview"] == [{"value": 1, "value.1": "Amit"}]
    assert [column["name"] for column in profile["columns"]] == ["value", "value.1"]
