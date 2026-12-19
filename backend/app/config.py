import os
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
from dotenv import load_dotenv

# Locate and load .env from backend directory or project root
BASE_DIR = Path(__file__).resolve().parent.parent
env_backend = BASE_DIR / ".env"
env_root = BASE_DIR.parent / ".env"

if env_backend.exists():
    load_dotenv(dotenv_path=env_backend, override=True)
elif env_root.exists():
    load_dotenv(dotenv_path=env_root, override=True)
else:
    load_dotenv(override=True)

def clean_database_url(raw: str) -> str:
    """Normalize a hosted-Postgres connection string.

    Some integrations (e.g. Supabase via Vercel) append a `supa=` query
    parameter that libpq rejects, so it is stripped.
    """
    raw = (raw or "").strip()
    if not raw:
        return ""
    parts = urlsplit(raw)
    query = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if k.lower() != "supa"]
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))


def read_database_url() -> str:
    """Hosted Postgres URL (Neon, Supabase, Vercel Postgres...). Empty means use SQLite."""
    return clean_database_url(os.getenv("DATABASE_URL", "") or os.getenv("POSTGRES_URL", ""))


class Settings:
    def __init__(self):
        self.ai_api_key: str = (os.getenv("AI_API_KEY", "") or os.getenv("GEMINI_API_KEY", "")).strip()
        self.ai_model: str = os.getenv("AI_MODEL", "gemini-3.5-flash-lite").strip()
        self.ai_base_url: str = os.getenv("AI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta").strip()
        self.openai_api_key: str = os.getenv("OPENAI_API_KEY", "").strip()
        self.openai_model: str = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
        self.openai_base_url: str = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").strip()
        default_db = "/tmp/prompts.db" if os.getenv("VERCEL") else str(BASE_DIR / "prompts.db")
        self.database_path: str = os.getenv("DATABASE_PATH", default_db).strip()
        self.database_url: str = read_database_url()
        self.port: int = int(os.getenv("PORT", "8000"))
        self.host: str = os.getenv("HOST", "127.0.0.1")

    def reload(self):
        if env_backend.exists():
            load_dotenv(dotenv_path=env_backend, override=True)
        self.ai_api_key = (os.getenv("AI_API_KEY", "") or os.getenv("GEMINI_API_KEY", "")).strip()
        self.ai_model = os.getenv("AI_MODEL", "gemini-3.5-flash-lite").strip()
        self.ai_base_url = os.getenv("AI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta").strip()
        self.openai_api_key = os.getenv("OPENAI_API_KEY", "").strip()
        self.openai_model = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
        self.openai_base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").strip()
        default_db = "/tmp/prompts.db" if os.getenv("VERCEL") else str(BASE_DIR / "prompts.db")
        self.database_path = os.getenv("DATABASE_PATH", default_db).strip()
        self.database_url = read_database_url()

    def update_runtime(
        self,
        api_key: str = None,
        model: str = None,
        openai_api_key: str = None,
        openai_model: str = None,
    ):
        if api_key is not None:
            self.ai_api_key = api_key.strip()
            os.environ["AI_API_KEY"] = self.ai_api_key
        if model is not None:
            self.ai_model = model.strip()
            os.environ["AI_MODEL"] = self.ai_model
        if openai_api_key is not None:
            self.openai_api_key = openai_api_key.strip()
            os.environ["OPENAI_API_KEY"] = self.openai_api_key
        if openai_model is not None:
            self.openai_model = openai_model.strip()
            os.environ["OPENAI_MODEL"] = self.openai_model

    @property
    def uses_postgres(self) -> bool:
        return bool(self.database_url)

    @property
    def has_gemini_key(self) -> bool:
        return bool(self.ai_api_key and len(self.ai_api_key) > 5)

    @property
    def has_openai_key(self) -> bool:
        return bool(self.openai_api_key and len(self.openai_api_key) > 5)

    @property
    def is_configured(self) -> bool:
        return self.has_gemini_key or self.has_openai_key

    @property
    def masked_api_key(self) -> str:
        if not self.ai_api_key:
            return ""
        return "••••••••••••••••"

settings = Settings()
