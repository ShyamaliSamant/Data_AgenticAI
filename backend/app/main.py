from fastapi import FastAPI, Request
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes.ai import router as ai_router
from app.api.routes.auth import router as auth_router
from app.api.routes.conversations import router as conversations_router
from app.api.routes.datasets import router as datasets_router
from app.api.routes.health import router as health_router
from app.core.config import settings
from app.core.database import lifespan

app = FastAPI(title="AI Data Analyst Agent API", lifespan=lifespan)

allowed_origins = [
    origin.strip().rstrip("/")
    for origin in settings.frontend_origin.split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(health_router, prefix="/api")
app.include_router(ai_router, prefix="/api/ai", tags=["ai"])
app.include_router(auth_router, prefix="/api/auth", tags=["auth"])
app.include_router(conversations_router, prefix="/api/conversations", tags=["conversations"])
app.include_router(datasets_router, prefix="/api/datasets", tags=["datasets"])


@app.exception_handler(RequestValidationError)
async def handle_request_validation_error(
    request: Request,
    error: RequestValidationError,
) -> JSONResponse:
    request_path = request.url.path.rstrip("/")
    if request_path == "/api/ai/chat":
        return JSONResponse(
            status_code=422,
            content={"detail": "Invalid AI chat request."},
        )

    if request_path == "/api/conversations" or request_path.startswith(
        "/api/conversations/"
    ):
        return JSONResponse(
            status_code=422,
            content={"detail": "Invalid conversation request."},
        )

    if request.url.path.rstrip("/") in {
        "/api/auth/register",
        "/api/auth/login",
    }:
        safe_errors = [
            {
                key: item[key]
                for key in ("loc", "msg", "type")
                if key in item
            }
            for item in error.errors()
        ]
        return JSONResponse(status_code=422, content={"detail": safe_errors})

    return await request_validation_exception_handler(request, error)


@app.get("/")
def root() -> dict[str, str]:
    return {"message": "AI Data Analyst Agent API", "status": "running"}
