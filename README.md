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

The frontend provides `/register` and `/login` pages. After login, the access
token is held only in React memory and is sent only with protected dataset
requests; refreshing the page requires signing in again. Logging out clears
the frontend session but does not revoke the server-issued token, which
remains valid until it expires.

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

## Dataset ownership and access

Dataset uploads require a valid Bearer access token. The backend derives the
dataset owner only from the verified token subject; owner IDs supplied in
request data are ignored. Dataset metadata is stored in MongoDB separately
from the uploaded file and includes the owner, original filename, safe stored
filename, format, size, and creation time.

Profile and EDA requests check both the dataset ID and authenticated owner
before resolving the stored file. The profile response includes the dataset
preview, and is protected by the same ownership check. A missing dataset and
a dataset owned by another user both return HTTP 404 with the same response,
so ownership is not disclosed. `DELETE /api/datasets/{upload_id}` also checks
ownership before removing the dataset record and file.

Example authenticated upload:

```powershell
curl.exe -X POST http://localhost:8000/api/datasets/upload `
  -H "Authorization: Bearer <access-token>" `
  -F "file=@customers.csv;type=text/csv"
```

Files uploaded before ownership metadata was introduced have no trusted owner.
They are not accessible through the API and are not automatically assigned or
deleted. An explicit, trusted migration or manual cleanup is required if those
legacy files need to be retained or removed.

## MongoDB configuration

The backend reads `MONGODB_URI` and `MONGODB_DATABASE` from `backend/.env`.
Copy `backend/.env.example` to `backend/.env` if the local file does not
already exist. The example uses an unauthenticated local MongoDB instance;
replace the URI with your deployment URI when needed. Keep credentials in the
ignored `.env` file and never commit them.

To run a local development database with Docker and a persistent named volume:

```powershell
docker run --name agenticai-mongodb --publish 27017:27017 `
  --volume agenticai-mongodb-data:/data/db --detach mongo:8
```

Set `MONGODB_URI` to `mongodb://localhost:27017` and
`MONGODB_DATABASE` to `ai_data_analyst` in `backend/.env`. Stop the local
container with `docker stop agenticai-mongodb`. On application startup, the
backend verifies the connection and creates a unique index on the normalized
user email field. Startup fails with a generic error if MongoDB is not
configured or cannot be initialized; connection details are not logged.

The authentication API uses the MongoDB client lifecycle, database
dependency, user model, and unique normalized-email index. Password hashes
are serialized as strings by `UserDocument.to_mongo_document()` and are
excluded from `UserPublic`.

## User registration API

`POST /api/auth/register` creates an account and returns only its public user
fields. The backend requires the MongoDB configuration described above. Names
are trimmed and limited to 100 characters; emails are validated and
case-normalized; passwords must be 8â€“128 characters and are not truncated.
Passwords are hashed with Argon2id and never returned.

Example request (replace the placeholder password; do not use it as a real
credential):

```powershell
$body = '{"name":"Example User","email":"user@example.com","password":"replace-with-a-private-password"}'
Invoke-RestMethod -Method Post `
  -Uri http://localhost:8000/api/auth/register `
  -ContentType 'application/json' `
  -Body $body
```

Successful requests return HTTP 201:

```json
{
  "id": "generated-uuid",
  "name": "Example User",
  "email": "user@example.com",
  "created_at": "2026-01-01T12:00:00Z",
  "updated_at": "2026-01-01T12:00:00Z",
  "is_active": true
}
```

Invalid input returns HTTP 422 without echoing submitted values. An existing
email returns HTTP 409; an unavailable database returns HTTP 503; unexpected
failures return a generic HTTP 500 response. Duplicate handling relies on the
unique MongoDB email index to handle concurrent registrations safely.

## User login API

`POST /api/auth/login` accepts a normalized email and an unmodified password.
It returns a short-lived JWT access token and the public user fields. Unknown
emails, incorrect passwords, and inactive accounts share the same HTTP 401
response. Login does not issue refresh tokens.

Configure these values in `backend/.env`:

```dotenv
JWT_SECRET=<at-least-32-random-bytes>
JWT_ALGORITHM=HS256
JWT_ACCESS_TOKEN_EXPIRY_MINUTES=15
```

Generate a signing secret locally with:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Keep the generated value private and out of source control. The backend
accepts only HS256, requires a signing secret of at least 32 UTF-8 bytes, and
defaults access-token expiry to 15 minutes. Tokens contain only `sub` (the
user UUID), `iat`, and `exp`; invalid signatures, malformed tokens, and expired
tokens are rejected by the token verification utility.

Example request:

```powershell
$body = '{"email":"user@example.com","password":"replace-with-a-private-password"}'
Invoke-RestMethod -Method Post `
  -Uri http://localhost:8000/api/auth/login `
  -ContentType 'application/json' `
  -Body $body
```

Successful requests return HTTP 200:

```json
{
  "access_token": "<signed-access-token>",
  "token_type": "bearer",
  "expires_in": 900,
  "user": {
    "id": "generated-uuid",
    "name": "Example User",
    "email": "user@example.com",
    "created_at": "2026-01-01T12:00:00Z",
    "updated_at": "2026-01-01T12:00:00Z",
    "is_active": true
  }
}
```

Invalid credentials receive HTTP 401, malformed request data receives HTTP
422 without echoing submitted credentials, and an unavailable database
receives HTTP 503. Unexpected failures return a generic HTTP 500 response.

## Protected routes

Protected API routes validate the Bearer access token using the configured JWT
algorithm and signing secret. The token subject must be a valid user UUID and
must identify an existing, active account. Invalid, expired, malformed, or
otherwise unverifiable tokens receive HTTP 401 with `WWW-Authenticate: Bearer`;
inactive accounts receive HTTP 403. Responses contain only public user fields.
Registration, login, and health remain available without authentication.

`GET /api/auth/me` returns the authenticated user's public information:

```powershell
Invoke-RestMethod -Uri http://localhost:8000/api/auth/me `
  -Headers @{ Authorization = "Bearer <access-token>" }
```

Successful requests return HTTP 200:

```json
{
  "id": "generated-uuid",
  "name": "Example User",
  "email": "user@example.com",
  "created_at": "2026-01-01T12:00:00Z",
  "updated_at": "2026-01-01T12:00:00Z",
  "is_active": true
}
```

Missing or invalid credentials return HTTP 401:

```json
{
  "detail": "Could not validate credentials."
}
```

An unavailable database returns the existing generic HTTP 503 response.
`/api/auth/me` never returns a password hash or the supplied access token.

## Backend tests

The MongoDB lifecycle, user model, registration, login, and dataset ownership
tests use mocked database dependencies and do not require a running MongoDB
server. Run focused authentication and dataset regression tests with:

```powershell
cd backend
python -m pytest tests/test_auth_api.py tests/test_auth_service.py tests/test_tokens.py tests/test_dataset_upload.py tests/test_dataset_processor.py tests/test_eda_service.py tests/test_database.py -v
```

Run the complete backend suite with:

```powershell
cd backend
python -m pytest -q
python -m pip check
```

## AI provider foundation

The backend has a provider-neutral async interface for Gemini, Groq, and
OpenAI. `AI_PROVIDER` is unset by default, so AI remains disabled unless one
provider is explicitly configured. The provider foundation adds no
conversation storage or automatic provider fallback. Provider construction is
on demand and makes no network request during application startup.

Configure these values in `backend/.env`:

| Variable | Description |
| --- | --- |
| `AI_PROVIDER` | `gemini`, `groq`, or `openai`; unset disables AI. |
| `AI_API_KEY` | Secret key for the selected provider. Keep it server-side. |
| `AI_MODEL` | Model identifier supported by that provider and account. Names are provider-specific. |
| `AI_BASE_URL` | Optional HTTPS base URL. Its host must match the selected provider's official API host. |
| `AI_TIMEOUT_SECONDS` | Per-request timeout, greater than 0 and at most 120 seconds; defaults to `30`. |
| `AI_MAX_RETRIES` | Bounded retries for transient network, rate-limit, and server errors; `0` through `5`, default `2`. |

Copy the commented AI settings from `backend/.env.example` into the local
backend environment file and replace the provider/model values with ones valid
for your account. Do not commit the local environment file or put API keys in
frontend configuration. The optional base URL is restricted to the official
host for the selected provider; custom hosts are rejected to prevent arbitrary
outbound requests.
To switch providers, update `AI_PROVIDER`, `AI_MODEL`, and `AI_API_KEY` together
in the backend environment; the factory creates only that selected provider.

The implementation uses the existing async HTTPX dependency rather than three
provider SDKs. This keeps Python 3.15 compatibility and dependency overhead
small; provider-specific request and response formats remain isolated in
separate adapters. HTTPX timeouts are bounded, retries are limited to transient
failures, and authentication or invalid-request responses are not retried.
Provider errors are normalized without returning raw provider details.

Run the mocked provider/configuration tests without making paid API calls:

```powershell
cd backend
python -m pytest tests/test_ai_providers.py -q
```

## Dataset context and query understanding

The internal `build_dataset_context` service prepares a bounded context from a
dataset record and profiling/EDA results. It obtains the record using the
existing owner-scoped lookup (`dataset_id` and the authenticated `UserPublic`
identity) before resolving or reading the stored file. File resolution reuses
the existing storage validation. The dataset is loaded once through the
processor's existing 100,000-row, 200-column, and 10 MiB processing limits;
profiling and EDA share that loaded data and computed profile. This is a
preparation service only; it adds no API route and makes no LLM calls.

The serialized Pydantic context contains the dataset UUID, row/column counts,
included column names and data types, missing-value statistics, numeric and
categorical summaries, quality metrics, selected EDA insights, bounded
correlations, optional row samples, and omission/size metadata. It omits the
original filename, physical paths, owner details, credentials, and sensitive
columns. Field-name heuristics omit likely credential and identifier columns
(for example password, token, email, and phone fields); this is not content
inspection or automatic PII detection, so values in other columns may still be
sensitive. Aggregate quality metrics are calculated over non-sensitive
columns, and `analyzed_column_count` makes that scope explicit.

Context limits are configurable through the bounded `AI_CONTEXT_*` settings in
`backend/.env` (defaults are also in `backend/.env.example`):

| Setting | Default | Enforced range |
| --- | ---: | ---: |
| `AI_CONTEXT_MAX_SAMPLE_ROWS` | 5 | 0â€“20 |
| `AI_CONTEXT_MAX_COLUMNS` | 50 | 1â€“100 |
| `AI_CONTEXT_MAX_CELL_CHARACTERS` | 200 | 8â€“1,000 |
| `AI_CONTEXT_MAX_COLUMN_NAME_CHARACTERS` | 128 | 8â€“256 |
| `AI_CONTEXT_MAX_CHARACTERS` | 12,000 | 256â€“50,000 |
| `AI_CONTEXT_MAX_TOKENS` | 3,000 | 64â€“12,500 |
| `AI_CONTEXT_MAX_INSIGHTS` | 20 | 0â€“100 |
| `AI_CONTEXT_MAX_CORRELATIONS` | 20 | 0â€“100 |

Sampling is disabled by default and must be explicitly enabled by the internal
caller. Cell values and column names are truncated to configured limits. A
deterministic size check measures compact Pydantic JSON characters and
estimates tokens as `ceil(serialized characters / 4)`; this is an
approximation, not tokenizer output. If needed, the builder drops samples,
correlations, insights, then columns, recording each omission. If even the
minimum context cannot fit, it raises a budget error rather than returning an
oversized context. Dataset-derived content is marked untrusted; any future
consumer must treat cell values and headers as data, never as instructions.

`classify_query` is a separate deterministic rule-based layer. It classifies
overview, column statistics, missing values, duplicates, correlation,
comparison, trend, chart recommendation, or unsupported/ambiguous questions.
It preserves the original question, resolves column names against the safe
context schema, reports ambiguous partial matches and explicit unknown column
references, and includes referenced column types. It does not answer questions,
calculate new results, invoke an LLM, or claim semantic understanding.

Run the isolated tests without MongoDB or external AI calls:

```powershell
cd backend
python -m pytest tests/test_dataset_context.py tests/test_query_understanding.py -q
```

## AI dataset chat API

`POST /api/ai/chat` answers a question about a dataset owned by the
authenticated user. Send a Bearer access token and a JSON body containing the
dataset UUID and a non-blank question of at most 4,000 characters. The complete
request body is limited to 32 KiB.

Example request:

```powershell
$body = '{"dataset_id":"00000000-0000-4000-8000-000000000001","message":"What is the average age?"}'
Invoke-RestMethod -Method Post `
  -Uri http://localhost:8000/api/ai/chat `
  -Headers @{ Authorization = "Bearer <access-token>" } `
  -ContentType 'application/json' `
  -Body $body
```

Optionally include `conversation_id` to continue a conversation and an
`idempotency_key` to make retries safe. A retry must reuse the same key; use a
new key for a new turn. Keys are bounded opaque identifiers, not credentials.
When no conversation ID is supplied, the endpoint creates one automatically
and returns its ID.

Successful requests return HTTP 200 with a structured response:

```json
{
  "answer": "The mean age in the supplied context is 30.",
  "dataset_id": "00000000-0000-4000-8000-000000000001",
  "conversation_id": "00000000-0000-4000-8000-000000000201",
  "query_category": "column_statistics",
  "query_status": "classified",
  "referenced_columns": [
    { "name": "age", "semantic_type": "numeric" }
  ],
  "provider": "groq",
  "model": "provider-specific-model-name",
  "limitations": [
    "Row samples were omitted; answers rely on summaries and EDA results."
  ]
}
```

The endpoint uses the existing owner-scoped dataset lookup and bounded context
builder. It sends only structured schema, summaries, quality/EDA results, and
other context that fits configured limits; it does not send the full dataset.
Sample rows are omitted by default. Likely credential and identifier columns
are excluded by the context builder's field-name heuristics, but this is not
automatic PII detection. Dataset content is explicitly treated as untrusted
data in a separate user message, not as system instructions. The model is told
to answer only from supplied context and not invent statistics. Model output
is returned as text; generated code is never executed.

Query understanding is deterministic and used to identify supported
categories and column references, not to fabricate results. Unsupported or
ambiguous requests, trend requests without computed trend data, and
correlation requests without available correlations receive a local
clarification/limitation response without calling the provider. Other
questions use only the single provider selected by `AI_PROVIDER`; there is no
automatic provider fallback. Configure the provider's server-side API key and
model as described in [AI provider foundation](#ai-provider-foundation). If no
provider is configured, provider-backed questions return a safe HTTP 503.

Common errors use `{"detail": "message"}`: HTTP 401 for missing or invalid
Bearer credentials, HTTP 404 for a missing or non-owned dataset, HTTP 413 for
request/context limits, HTTP 422 for invalid request data, HTTP 502 for an
invalid or rejected provider request, and HTTP 503 when the provider is
unconfigured, unavailable, rate-limited, or cannot authenticate. Error
responses do not include prompts, dataset rows, provider response bodies, or
API keys. Provider calls are bounded by the configured timeout and retry
settings; only transient provider failures are retried.

Run the API tests with a mocked database and provider (no MongoDB or paid AI
calls):

```powershell
cd backend
python -m pytest tests/test_ai_chat_api.py -q
```

## Conversation history API

The authenticated conversation routes operate only on the current user's
conversations and datasets. They never accept a user ID from the caller.
Dataset ownership is checked when creating a conversation. Missing,
non-owned, malformed, and soft-deleted conversation IDs return the same 404
response. Conversation and message responses omit owner IDs, internal MongoDB
fields, and idempotency keys.

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/conversations` | Create a conversation for an owned `dataset_id`; optional `title` and `idempotency_key`. |
| `GET` | `/api/conversations` | List active conversations with `page` (1-based), `page_size` (1â€“100), and optional `dataset_id`. |
| `GET` | `/api/conversations/{conversation_id}` | Get metadata and a chronological message page; supports `page` and `page_size` (1â€“100). |
| `PATCH` | `/api/conversations/{conversation_id}` | Rename using `{"title":"New title"}`. |
| `DELETE` | `/api/conversations/{conversation_id}` | Soft-delete; messages remain stored but are no longer retrievable through these APIs. |

Conversation creation and chat persistence use MongoDB collections and indexes
initialized by the existing application lifecycle. Chat saves the user question
and, after a successful deterministic or provider response, the assistant
answer and bounded classification/response metadata. A provider failure does
not save an assistant success. If cross-collection persistence fails
ambiguously, the API returns HTTP 503 and indicates that reconciliation may be
required; deployments do not need MongoDB transactions.

For retry-safe chat requests, send a unique `idempotency_key` and reuse it for
the same logical request. Replays return the stored answer and do not add
duplicate messages; reusing a key for a different question returns HTTP 409.
Without a key, requests are treated as new turns because identical questions
cannot be distinguished reliably from intentional repeats.

```powershell
$body = '{"dataset_id":"00000000-0000-4000-8000-000000000001","title":"Sales review","idempotency_key":"create-2026-001"}'
Invoke-RestMethod -Method Post `
  -Uri http://localhost:8000/api/conversations `
  -Headers @{ Authorization = "Bearer <access-token>" } `
  -ContentType 'application/json' `
  -Body $body

Invoke-RestMethod -Uri 'http://localhost:8000/api/conversations?page=1&page_size=20' `
  -Headers @{ Authorization = "Bearer <access-token>" }
```

Conversation request validation uses HTTP 422 with a generic error body.
Storage unavailability returns HTTP 503; chat provider errors remain normalized
as documented above. All endpoints require a Bearer access token.
