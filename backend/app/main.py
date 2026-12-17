from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.datasets import router as datasets_router
from app.api.routes.health import router as health_router
from app.core.config import settings

app = FastAPI(title="AI Data Analyst Agent API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router, prefix="/api")
app.include_router(datasets_router, prefix="/api/datasets", tags=["datasets"])


@app.get("/")
def root() -> dict[str, str]:
    return {"message": "AI Data Analyst Agent API", "status": "running"}
