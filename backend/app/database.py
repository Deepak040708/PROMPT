"""Prompt storage.

Two backends share one set of functions:

* SQLite (default): local file. On Vercel this lives in /tmp, which is
  ephemeral, so history there is best-effort.
* Postgres: used automatically when DATABASE_URL (or POSTGRES_URL) is set.
  Works with Neon, Supabase, Vercel Postgres or any standard Postgres and
  gives durable history that is shared between serverless instances.

All statements are written with `?` placeholders and adapted for Postgres.
"""
import logging
import sqlite3
import datetime
from typing import Optional, List, Dict, Any
from .config import settings

logger = logging.getLogger("promptcraft.db")

# Arbitrary constant used to serialize schema setup across concurrent cold starts.
_SCHEMA_LOCK_ID = 727274

_MIGRATION_COLUMNS = ["purpose", "context", "output_format", "constraints", "device_id"]

# Backends whose schema has been created in this process (keyed by URL or file path).
_schema_ready: set = set()


def using_postgres() -> bool:
    return settings.uses_postgres


def _db_key() -> str:
    return settings.database_url or settings.database_path


def get_connection():
    """Open a new connection to the active backend (callers must close it)."""
    if using_postgres():
        import psycopg
        from psycopg.rows import dict_row

        return psycopg.connect(settings.database_url, row_factory=dict_row, connect_timeout=10)
    conn = sqlite3.connect(settings.database_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _adapt(sql: str) -> str:
    """Convert `?` placeholders to Postgres `%s` style when needed."""
    return sql.replace("?", "%s") if using_postgres() else sql


def _like_operator() -> str:
    # SQLite LIKE is case-insensitive for ASCII; Postgres needs ILIKE for the same behaviour.
    return "ILIKE" if using_postgres() else "LIKE"


def _require_device(device_id: Optional[str]) -> str:
    """Every read/write is scoped to one device. Refuse to run unscoped queries."""
    cleaned = (device_id or "").strip()
    if not cleaned:
        raise ValueError("device_id is required for all prompt queries.")
    return cleaned


def _init_sqlite() -> None:
    conn = get_connection()
    try:
        with conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS prompts (
                    id TEXT PRIMARY KEY,
                    original_idea TEXT NOT NULL,
                    generated_prompt TEXT NOT NULL,
                    purpose TEXT,
                    context TEXT,
                    output_format TEXT,
                    constraints TEXT,
                    language_detected TEXT,
                    clarification_question TEXT,
                    is_saved INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
            """)

            # Safe backward-compatible migration for existing databases
            cursor = conn.cursor()
            cursor.execute("PRAGMA table_info(prompts)")
            existing_cols = {row["name"] for row in cursor.fetchall()}

            for col_name in _MIGRATION_COLUMNS:
                if col_name not in existing_cols:
                    conn.execute(f"ALTER TABLE prompts ADD COLUMN {col_name} TEXT")

            conn.execute("CREATE INDEX IF NOT EXISTS idx_prompts_created_at ON prompts(created_at DESC);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_prompts_is_saved ON prompts(is_saved);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_prompts_device_id ON prompts(device_id);")
    finally:
        conn.close()


def _init_postgres() -> None:
    conn = get_connection()
    try:
        cur = conn.cursor()
        # Several serverless instances may start at once; serialize DDL so they don't race.
        cur.execute("SELECT pg_advisory_xact_lock(%s)", (_SCHEMA_LOCK_ID,))
        cur.execute("""
            CREATE TABLE IF NOT EXISTS prompts (
                id TEXT PRIMARY KEY,
                original_idea TEXT NOT NULL,
                generated_prompt TEXT NOT NULL,
                purpose TEXT,
                context TEXT,
                output_format TEXT,
                constraints TEXT,
                language_detected TEXT,
                clarification_question TEXT,
                is_saved INTEGER NOT NULL DEFAULT 0,
                device_id TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
        for col_name in _MIGRATION_COLUMNS:
            cur.execute(f"ALTER TABLE prompts ADD COLUMN IF NOT EXISTS {col_name} TEXT")
        cur.execute("CREATE INDEX IF NOT EXISTS idx_prompts_created_at ON prompts(created_at DESC)")
        cur.execute("CREATE INDEX IF NOT EXISTS idx_prompts_is_saved ON prompts(is_saved)")
        cur.execute("CREATE INDEX IF NOT EXISTS idx_prompts_device_id ON prompts(device_id)")
        conn.commit()
    finally:
        conn.close()


def init_db():
    """Create the schema on the active backend (safe to call repeatedly)."""
    if using_postgres():
        _init_postgres()
    else:
        _init_sqlite()
    _schema_ready.add(_db_key())


def _execute(sql: str, params=(), fetch: str = "none"):
    """Run one statement in its own transaction.

    fetch: "none" | "one" | "all". Returns (result, rowcount).
    The schema is created lazily, so a transient failure during start-up
    (e.g. the database being briefly unreachable) heals on the next request.
    """
    if _db_key() not in _schema_ready:
        init_db()
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(_adapt(sql), params)
        if fetch == "one":
            result = cur.fetchone()
        elif fetch == "all":
            result = cur.fetchall()
        else:
            result = None
        rowcount = cur.rowcount
        conn.commit()
        return result, rowcount
    finally:
        conn.close()


def insert_prompt(
    prompt_id: str,
    original_idea: str,
    generated_prompt: str,
    purpose: Optional[str] = None,
    context: Optional[str] = None,
    output_format: Optional[str] = None,
    constraints: Optional[str] = None,
    language_detected: Optional[str] = None,
    clarification_question: Optional[str] = None,
    is_saved: bool = False,
    device_id: Optional[str] = None
) -> Dict[str, Any]:
    device_id = _require_device(device_id)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    _execute(
        """
        INSERT INTO prompts (
            id, original_idea, generated_prompt, purpose, context,
            output_format, constraints, language_detected,
            clarification_question, is_saved, device_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            prompt_id,
            original_idea,
            generated_prompt,
            purpose,
            context,
            output_format,
            constraints,
            language_detected,
            clarification_question,
            1 if is_saved else 0,
            device_id,
            now,
            now
        )
    )
    return get_prompt_by_id(prompt_id, device_id=device_id)


def get_prompt_by_id(prompt_id: str, device_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    device_id = _require_device(device_id)
    row, _ = _execute(
        "SELECT * FROM prompts WHERE id = ? AND device_id = ?",
        (prompt_id, device_id),
        fetch="one",
    )
    return dict(row) if row else None


def _escape_like(term: str) -> str:
    """Escape LIKE wildcards so user input is matched literally."""
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _build_filters(search: Optional[str], saved_only: bool, device_id: str):
    query = " WHERE device_id = ?"
    params: list = [device_id]

    if saved_only:
        query += " AND is_saved = 1"

    if search and search.strip():
        op = _like_operator()
        query += (
            f" AND (original_idea {op} ? ESCAPE '\\' OR generated_prompt {op} ? ESCAPE '\\'"
            f" OR purpose {op} ? ESCAPE '\\' OR context {op} ? ESCAPE '\\')"
        )
        term = f"%{_escape_like(search.strip())}%"
        params.extend([term, term, term, term])

    return query, params


def list_prompts(
    search: Optional[str] = None,
    saved_only: bool = False,
    device_id: Optional[str] = None,
    limit: int = 100,
    offset: int = 0
) -> List[Dict[str, Any]]:
    device_id = _require_device(device_id)
    where, params = _build_filters(search, saved_only, device_id)
    query = "SELECT * FROM prompts" + where + " ORDER BY created_at DESC LIMIT ? OFFSET ?"
    params.extend([limit, offset])
    rows, _ = _execute(query, params, fetch="all")
    return [dict(row) for row in rows]


def count_prompts(search: Optional[str] = None, saved_only: bool = False, device_id: Optional[str] = None) -> int:
    device_id = _require_device(device_id)
    where, params = _build_filters(search, saved_only, device_id)
    row, _ = _execute("SELECT COUNT(*) AS n FROM prompts" + where, params, fetch="one")
    return int(row["n"])


def update_prompt_text(prompt_id: str, new_prompt_text: str, device_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    device_id = _require_device(device_id)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    _, rowcount = _execute(
        "UPDATE prompts SET generated_prompt = ?, updated_at = ? WHERE id = ? AND device_id = ?",
        (new_prompt_text, now, prompt_id, device_id),
    )
    if rowcount == 0:
        return None
    return get_prompt_by_id(prompt_id, device_id=device_id)


def toggle_save_prompt(prompt_id: str, explicit_save: Optional[bool] = None, device_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    device_id = _require_device(device_id)
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    if explicit_save is None:
        # Single atomic statement: flip the current value.
        _, rowcount = _execute(
            "UPDATE prompts SET is_saved = 1 - is_saved, updated_at = ? WHERE id = ? AND device_id = ?",
            (now, prompt_id, device_id),
        )
    else:
        _, rowcount = _execute(
            "UPDATE prompts SET is_saved = ?, updated_at = ? WHERE id = ? AND device_id = ?",
            (1 if explicit_save else 0, now, prompt_id, device_id),
        )
    if rowcount == 0:
        return None
    return get_prompt_by_id(prompt_id, device_id=device_id)


def delete_prompt(prompt_id: str, device_id: Optional[str] = None) -> bool:
    device_id = _require_device(device_id)
    _, rowcount = _execute(
        "DELETE FROM prompts WHERE id = ? AND device_id = ?",
        (prompt_id, device_id),
    )
    return rowcount > 0
