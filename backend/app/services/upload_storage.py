import codecs
import json
import os
import posixpath
import shutil
import tempfile
import uuid
import zipfile
import zlib
from dataclasses import dataclass
from pathlib import Path
from pathlib import PurePosixPath
from typing import BinaryIO
from uuid import UUID
from xml.etree import ElementTree

from fastapi import UploadFile

MAX_UPLOAD_SIZE = 10 * 1024 * 1024
UPLOAD_DIRECTORY = Path(__file__).resolve().parents[2] / "data" / "uploads"
ALLOWED_EXTENSIONS = {".csv", ".xlsx"}
CHUNK_SIZE = 64 * 1024
MAX_XLSX_XML_SIZE = 1024 * 1024
OFFICE_RELATIONSHIPS_NAMESPACE = (
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
)


class UploadValidationError(Exception):
    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message


@dataclass(frozen=True)
class StoredDataset:
    upload_id: str
    filename: str
    file_type: str
    size_bytes: int
    path: Path


def sanitize_filename(filename: str | None) -> str:
    normalized = (filename or "").replace("\\", "/")
    basename = normalized.rsplit("/", 1)[-1]
    safe_name = "".join(
        character
        for character in basename
        if ord(character) >= 32 and ord(character) != 127
    ).strip().strip(".")

    if not safe_name:
        safe_name = "dataset"

    suffix = Path(safe_name).suffix
    if len(safe_name) > 255:
        safe_name = safe_name[: 255 - len(suffix)] + suffix
    return safe_name


def resolve_uploaded_dataset(upload_id: str) -> StoredDataset:
    try:
        normalized_id = str(UUID(upload_id))
    except (AttributeError, TypeError, ValueError) as error:
        raise UploadValidationError(400, "Invalid upload ID.") from error

    if normalized_id != upload_id.lower():
        raise UploadValidationError(400, "Invalid upload ID.")

    try:
        upload_root = UPLOAD_DIRECTORY.resolve(strict=True)
    except FileNotFoundError as error:
        raise UploadValidationError(404, "Uploaded dataset was not found.") from error

    if upload_root != UPLOAD_DIRECTORY.absolute():
        raise UploadValidationError(404, "Uploaded dataset was not found.")

    matches: list[tuple[str, Path]] = []
    for extension in ALLOWED_EXTENSIONS:
        candidate = UPLOAD_DIRECTORY / f"{normalized_id}{extension}"
        try:
            resolved_path = candidate.resolve(strict=True)
        except FileNotFoundError:
            continue

        if resolved_path.parent != upload_root or not resolved_path.is_file():
            raise UploadValidationError(404, "Uploaded dataset was not found.")
        matches.append((extension, resolved_path))

    if len(matches) != 1:
        raise UploadValidationError(404, "Uploaded dataset was not found.")

    extension, dataset_path = matches[0]
    metadata_path = upload_root / f"{normalized_id}.json"
    filename = f"{normalized_id}{extension}"
    try:
        resolved_metadata_path = metadata_path.resolve(strict=True)
    except FileNotFoundError:
        resolved_metadata_path = None

    if resolved_metadata_path is not None:
        if resolved_metadata_path.parent != upload_root:
            raise UploadValidationError(404, "Uploaded dataset was not found.")
        try:
            with resolved_metadata_path.open("rb") as metadata_file:
                metadata_bytes = metadata_file.read(4097)
            if len(metadata_bytes) > 4096:
                raise UploadValidationError(422, "Stored dataset metadata is invalid.")

            metadata = json.loads(metadata_bytes)
            stored_filename = metadata["filename"]
            if (
                not isinstance(stored_filename, str)
                or sanitize_filename(stored_filename) != stored_filename
                or Path(stored_filename).suffix.lower() != extension
                or metadata["file_type"] != extension[1:]
                or metadata["size_bytes"] != dataset_path.stat().st_size
            ):
                raise UploadValidationError(422, "Stored dataset metadata is invalid.")
            filename = stored_filename
        except UploadValidationError:
            raise
        except (OSError, UnicodeDecodeError, json.JSONDecodeError, KeyError, TypeError) as error:
            raise UploadValidationError(422, "Stored dataset metadata is invalid.") from error

    size_bytes = dataset_path.stat().st_size
    if size_bytes > MAX_UPLOAD_SIZE:
        raise UploadValidationError(413, "File exceeds the 10 MB limit.")

    return StoredDataset(
        upload_id=normalized_id,
        filename=filename,
        file_type=extension[1:],
        size_bytes=size_bytes,
        path=dataset_path,
    )


def validate_xlsx(file: BinaryIO) -> None:
    try:
        with zipfile.ZipFile(file) as archive:
            members = {info.filename: info for info in archive.infolist()}
            required_members = {
                "[Content_Types].xml",
                "_rels/.rels",
                "xl/workbook.xml",
                "xl/_rels/workbook.xml.rels",
            }
            if not required_members.issubset(members):
                raise UploadValidationError(400, "Invalid XLSX file structure.")

            roots = {}
            for name, expected_root in (
                ("[Content_Types].xml", "Types"),
                ("_rels/.rels", "Relationships"),
                ("xl/workbook.xml", "workbook"),
                ("xl/_rels/workbook.xml.rels", "Relationships"),
            ):
                info = archive.getinfo(name)
                if info.file_size > MAX_XLSX_XML_SIZE:
                    raise UploadValidationError(400, "Invalid XLSX file structure.")
                xml_content = archive.read(name)
                if b"<!DOCTYPE" in xml_content.upper() or b"<!ENTITY" in xml_content.upper():
                    raise UploadValidationError(400, "Invalid XLSX file structure.")
                root = ElementTree.fromstring(xml_content)
                if root.tag.rsplit("}", 1)[-1] != expected_root:
                    raise UploadValidationError(400, "Invalid XLSX file structure.")
                roots[name] = root

            content_types = {
                element.attrib.get("PartName")
                for element in roots["[Content_Types].xml"]
                if element.tag.rsplit("}", 1)[-1] == "Override"
            }
            if "/xl/workbook.xml" not in content_types:
                raise UploadValidationError(400, "Invalid XLSX file structure.")

            package_relationships = roots["_rels/.rels"]
            if not any(
                element.attrib.get("Type", "").endswith("/officeDocument")
                and element.attrib.get("Target")
                in {"xl/workbook.xml", "/xl/workbook.xml"}
                for element in package_relationships
            ):
                raise UploadValidationError(400, "Invalid XLSX file structure.")

            workbook_relationships = roots["xl/_rels/workbook.xml.rels"]
            relationships_by_id = {
                element.attrib.get("Id"): element
                for element in workbook_relationships
                if element.attrib.get("Id")
            }
            sheets = [
                element
                for element in roots["xl/workbook.xml"].iter()
                if element.tag.rsplit("}", 1)[-1] == "sheet"
            ]
            if not sheets:
                raise UploadValidationError(400, "Invalid XLSX file structure.")

            for sheet in sheets:
                relationship_id = sheet.attrib.get(
                    f"{{{OFFICE_RELATIONSHIPS_NAMESPACE}}}id"
                )
                relationship = relationships_by_id.get(relationship_id)
                if (
                    relationship is None
                    or not relationship.attrib.get("Type", "").endswith("/worksheet")
                    or relationship.attrib.get("TargetMode") == "External"
                ):
                    raise UploadValidationError(400, "Invalid XLSX file structure.")

                target = relationship.attrib.get("Target", "")
                if "\\" in target or ".." in PurePosixPath(target).parts:
                    raise UploadValidationError(400, "Invalid XLSX file structure.")
                worksheet_path = posixpath.normpath(
                    target.lstrip("/")
                    if target.startswith("/")
                    else posixpath.join("xl", target)
                )
                if worksheet_path == ".." or worksheet_path.startswith("../"):
                    raise UploadValidationError(400, "Invalid XLSX file structure.")
                worksheet_info = members.get(worksheet_path)
                if (
                    worksheet_info is None
                    or worksheet_info.file_size > MAX_XLSX_XML_SIZE
                    or f"/{worksheet_path}" not in content_types
                ):
                    raise UploadValidationError(400, "Invalid XLSX file structure.")
                worksheet_root = ElementTree.fromstring(archive.read(worksheet_path))
                if worksheet_root.tag.rsplit("}", 1)[-1] != "worksheet":
                    raise UploadValidationError(400, "Invalid XLSX file structure.")
    except UploadValidationError:
        raise
    except (
        zipfile.BadZipFile,
        KeyError,
        ElementTree.ParseError,
        EOFError,
        NotImplementedError,
        RuntimeError,
        ValueError,
        zlib.error,
    ) as error:
        raise UploadValidationError(400, "Invalid XLSX file structure.") from error


async def store_uploaded_dataset(upload: UploadFile) -> dict[str, str | int]:
    filename = sanitize_filename(upload.filename)
    extension = Path(filename).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise UploadValidationError(
            415,
            "Unsupported file extension. Supported formats are .csv and .xlsx.",
        )

    UPLOAD_DIRECTORY.mkdir(parents=True, exist_ok=True)
    staging_path: Path | None = None
    stored_path: Path | None = None
    metadata_path: Path | None = None
    size_bytes = 0
    csv_decoder = codecs.getincrementaldecoder("utf-8-sig")() if extension == ".csv" else None

    try:
        with tempfile.NamedTemporaryFile(
            mode="w+b",
            prefix=".upload-",
            dir=UPLOAD_DIRECTORY,
            delete=False,
        ) as staged_file:
            staging_path = Path(staged_file.name)
            while True:
                chunk = await upload.read(
                    min(CHUNK_SIZE, MAX_UPLOAD_SIZE - size_bytes + 1)
                )
                if not chunk:
                    break

                size_bytes += len(chunk)
                if size_bytes > MAX_UPLOAD_SIZE:
                    raise UploadValidationError(413, "File exceeds the 10 MB limit.")

                if csv_decoder is not None:
                    try:
                        csv_decoder.decode(chunk)
                    except UnicodeDecodeError as error:
                        raise UploadValidationError(
                            400,
                            "CSV files must use UTF-8 encoding.",
                        ) from error
                staged_file.write(chunk)

            if size_bytes == 0:
                raise UploadValidationError(400, "Uploaded file is empty.")

            if csv_decoder is not None:
                try:
                    csv_decoder.decode(b"", final=True)
                except UnicodeDecodeError as error:
                    raise UploadValidationError(
                        400,
                        "CSV files must use UTF-8 encoding.",
                    ) from error
            else:
                staged_file.flush()
                staged_file.seek(0)
                validate_xlsx(staged_file)

        for _ in range(3):
            upload_id = str(uuid.uuid4())
            candidate_path = UPLOAD_DIRECTORY / f"{upload_id}{extension}"
            try:
                descriptor = os.open(
                    candidate_path,
                    os.O_WRONLY | os.O_CREAT | os.O_EXCL,
                    0o600,
                )
            except FileExistsError:
                continue

            stored_path = candidate_path
            with os.fdopen(descriptor, "wb") as destination:
                with staging_path.open("rb") as source:
                    shutil.copyfileobj(source, destination, length=CHUNK_SIZE)

            candidate_metadata_path = UPLOAD_DIRECTORY / f"{upload_id}.json"
            try:
                metadata_descriptor = os.open(
                    candidate_metadata_path,
                    os.O_WRONLY | os.O_CREAT | os.O_EXCL,
                    0o600,
                )
            except FileExistsError:
                stored_path.unlink(missing_ok=True)
                stored_path = None
                continue

            metadata_path = candidate_metadata_path
            with os.fdopen(metadata_descriptor, "w", encoding="utf-8") as metadata_file:
                json.dump(
                    {
                        "filename": filename,
                        "file_type": extension[1:],
                        "size_bytes": size_bytes,
                    },
                    metadata_file,
                )
            break
        else:
            raise OSError("Unable to allocate a unique upload filename.")

        return {
            "upload_id": upload_id,
            "filename": filename,
            "file_type": extension[1:],
            "size_bytes": size_bytes,
            "status": "uploaded",
        }
    except Exception:
        if stored_path is not None:
            stored_path.unlink(missing_ok=True)
        if metadata_path is not None:
            metadata_path.unlink(missing_ok=True)
        raise
    finally:
        if staging_path is not None:
            staging_path.unlink(missing_ok=True)
