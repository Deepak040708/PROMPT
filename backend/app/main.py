import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from .config import settings
from .database import init_db
from .routes import prompts, settings as settings_routes

logger = logging.getLogger("promptcraft.main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create tables on start-up. A failure here must not stop the app from
    # booting: the schema is created lazily on the first query as well.
    try:
        init_db()
    except Exception as exc:
        logger.error("Database initialisation failed (will retry on first request): %s", exc)
    if os.getenv("VERCEL") and not settings.uses_postgres:
        logger.warning(
            "Running on Vercel with SQLite in /tmp: history is NOT durable. "
            "Set DATABASE_URL to a hosted Postgres database to keep history."
        )
    yield

app = FastAPI(
    title="PromptCraft API",
    description="Intelligent AI Prompt Engineering Backend",
    version="1.1.0",
    lifespan=lifespan
)

# CORS: only the known frontends may call the API from a browser.
# Override with a comma-separated CORS_ORIGINS environment variable.
DEFAULT_CORS_ORIGINS = [
    "https://promptcraft-dusky.vercel.app",
    "https://deepak040708.github.io",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]
_cors_env = os.getenv("CORS_ORIGINS", "").strip()
cors_origins = [o.strip() for o in _cors_env.split(",") if o.strip()] or DEFAULT_CORS_ORIGINS

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,  # no cookies are used; identity is the X-Device-ID header
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Device-ID", "X-AI-Model", "X-Admin-Token"],
)

# Register routers
app.include_router(prompts.router)
app.include_router(settings_routes.router)

@app.get("/health")
@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "app": "PromptCraft",
        "version": "1.1.0",
        "ai_configured": settings.is_configured,
        "model": settings.ai_model,
        "database": "postgres" if settings.uses_postgres else "sqlite",
        "durable_history": settings.uses_postgres or not os.getenv("VERCEL"),
    }

# If frontend is built, serve static files
frontend_dist = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if frontend_dist.exists() and (frontend_dist / "index.html").exists():
    app.mount("/assets", StaticFiles(directory=str(frontend_dist / "assets")), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        file_path = frontend_dist / full_path
        if file_path.exists() and file_path.is_file():
            return FileResponse(file_path)
        return FileResponse(frontend_dist / "index.html")
else:
    @app.get("/")
    async def root():
        return {
            "message": "Welcome to PromptCraft API",
            "docs": "/docs",
            "health": "/api/health"
        }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host=settings.host, port=settings.port, reload=True)
