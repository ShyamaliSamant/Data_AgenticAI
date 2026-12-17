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
