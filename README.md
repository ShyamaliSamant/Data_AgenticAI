# AI Data Analyst Agent

Initial full-stack foundation for an AI-powered data analyst.

## Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

The API is available at `http://localhost:8000`; its health endpoint is
`http://localhost:8000/api/health`.

## Frontend

```powershell
cd frontend
npm install
npm run dev
```

Set `VITE_API_BASE_URL` in `frontend/.env` if the backend is hosted somewhere
other than `http://localhost:8000`. See `frontend/.env.example`.

## Dataset upload API

`POST /api/datasets/upload` accepts a multipart form field named `file`.
Supported formats are UTF-8 (optionally with BOM) `.csv` and valid `.xlsx`
workbooks. The maximum upload size is 10 MB. Files are stored using generated
UUID filenames under `backend/data/uploads/`; original filenames are retained
only as sanitized metadata beside the generated file, never as the physical
storage filename.

Example:

```powershell
curl.exe -X POST http://localhost:8000/api/datasets/upload `
  -F "file=@customers.csv;type=text/csv"
```

Successful uploads return HTTP 201:

```json
{
  "upload_id": "generated-uuid",
  "filename": "customers.csv",
  "file_type": "csv",
  "size_bytes": 2048,
  "status": "uploaded"
}
```

Validation errors return HTTP 400 for empty or malformed content, HTTP 413
when the size limit is exceeded, and HTTP 415 for unsupported extensions.
Unexpected storage failures return HTTP 500 with a generic message. Error
responses use FastAPI's `{"detail": "message"}` structure.

## Dataset profile API

`GET /api/datasets/{upload_id}/profile` reads a previously uploaded dataset and
returns its shape, first ten rows, column types, missing-value counts, duplicate
rows, and numeric/categorical columns. It accepts only upload UUIDs created by
the upload endpoint and supports `.csv` and `.xlsx` files. CSV input must be
UTF-8 or UTF-8 with BOM; Excel profiles use the first worksheet and cached
formula values only (formulas are not evaluated).

Processing is limited to 100,000 rows and 200 columns. XLSX archives are also
checked before parsing and rejected when their expanded size exceeds 100 MiB or
an individual member's compression ratio exceeds 100:1.

Example request:

```powershell
curl.exe http://localhost:8000/api/datasets/00000000-0000-4000-8000-000000000001/profile
```

Example response:

```json
{
  "upload_id": "00000000-0000-4000-8000-000000000001",
  "filename": "customers.csv",
  "file_type": "csv",
  "shape": { "rows": 2, "columns": 2 },
  "preview": [
    { "name": "Amit", "age": 25 },
    { "name": "Sara", "age": null }
  ],
  "columns": [
    {
      "name": "name",
      "dtype": "str",
      "missing_count": 0,
      "missing_percentage": 0.0,
      "unique_count": 2,
      "category": "categorical"
    },
    {
      "name": "age",
      "dtype": "float64",
      "missing_count": 1,
      "missing_percentage": 50.0,
      "unique_count": 1,
      "category": "numeric"
    }
  ],
  "quality": {
    "total_missing_values": 1,
    "duplicate_rows": 0,
    "duplicate_percentage": 0.0
  },
  "numeric_columns": ["age"],
  "categorical_columns": ["name"]
}
```

Errors use `{"detail": "message"}`: HTTP 400 for invalid IDs or malformed
datasets, 404 when an upload is not found, 413 when file or processing limits
are exceeded, 422 when a workbook cannot be processed, and 500 for unexpected
internal failures.

## Dataset EDA API

`GET /api/datasets/{upload_id}/eda` analyzes a previously uploaded CSV or XLSX
dataset using the same UUID-validated storage lookup and processing limits as
the profile endpoint. It returns dataset dimensions and memory usage; numeric
column statistics (count, mean, median, mode, sample standard deviation and
variance, minimum, maximum, quartiles, skewness, missing and infinite counts);
categorical frequencies (up to 10 values per column); Pearson correlations;
data-quality measures; and rule-based insights.

Example request:

```powershell
curl.exe http://localhost:8000/api/datasets/00000000-0000-4000-8000-000000000001/eda
```

Example response:

```json
{
  "upload_id": "00000000-0000-4000-8000-000000000001",
  "filename": "customers.csv",
  "file_type": "csv",
  "overview": {
    "total_rows": 3,
    "total_columns": 2,
    "numeric_columns": 1,
    "categorical_columns": 1,
    "datetime_columns": 0,
    "memory_usage_bytes": 317
  },
  "numeric_analysis": {
    "age": {
      "count": 3,
      "mean": 30.0,
      "median": 30.0,
      "mode": 20,
      "standard_deviation": 10.0,
      "variance": 100.0,
      "minimum": 20.0,
      "maximum": 40.0,
      "percentiles": { "25": 25.0, "50": 30.0, "75": 35.0 },
      "skewness": 0.0,
      "missing_count": 0,
      "infinite_count": 0
    }
  },
  "categorical_analysis": {
    "city": {
      "count": 3,
      "unique_count": 2,
      "most_frequent_value": "Delhi",
      "most_frequent_count": 2,
      "top_categories": [
        { "value": "Delhi", "count": 2 },
        { "value": "Pune", "count": 1 }
      ],
      "missing_count": 0
    }
  },
  "correlation_matrix": {},
  "correlation_message": "At least two non-constant numeric columns with finite observations are required.",
  "data_quality": {
    "total_missing_values": 0,
    "duplicate_rows": 0,
    "duplicate_percentage": 0.0,
    "completeness_percentage": 100.0
  },
  "insights": []
}
```

Insights are derived deterministically from the dataset: missing values,
duplicate rows, zero-variance numeric columns, skewness with absolute value at
least 1, categorical imbalance of at least 80%, and numeric pairs whose
absolute Pearson correlation is at least 0.8. Correlation is descriptive and
does not imply causation. Correlations omit constant or unusable columns and
are limited to 200 numeric columns; when fewer than two usable columns exist,
the matrix is empty with an explanatory `correlation_message`. Numeric
statistics omit non-finite values and return null for undefined results.

Errors use `{"detail": "message"}`: HTTP 400 for invalid IDs or malformed
datasets, 404 when an upload is not found, 413 when file or processing limits
are exceeded, 422 when a dataset cannot be processed, and 500 for unexpected
internal failures.
