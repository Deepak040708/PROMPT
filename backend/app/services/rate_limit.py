"""
Lightweight in-memory sliding-window rate limiter for API routes.
"""

from collections import deque
import threading
import time
from typing import Deque, Dict, Optional

from fastapi import HTTPException, Request


class SlidingWindowRateLimiter:
    """In-memory per-client sliding-window rate limiter."""

    def __init__(self, max_requests: int = 25, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = {}
        self._lock = threading.Lock()

    def clear(self) -> None:
        """Reset recorded hits (useful for unit tests)."""
        with self._lock:
            self._hits.clear()

    def check(self, key: str) -> None:
        """Record a request for key or raise HTTP 429 if limit is exceeded."""
        now = time.monotonic()
        cutoff = now - self.window_seconds

        with self._lock:
            bucket = self._hits.get(key)
            if bucket is None:
                bucket = deque()
                self._hits[key] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self.max_requests:
                raise HTTPException(
                    status_code=429,
                    detail="You're generating very fast — please wait a few seconds and try again.",
                )

            bucket.append(now)


prompt_rate_limiter = SlidingWindowRateLimiter(max_requests=25, window_seconds=60)


def resolve_rate_limit_key(request: Optional[Request], device_id: Optional[str]) -> str:
    """Derive a stable per-client key from device_id and forwarded client IP."""
    ip = "unknown"
    if request is not None:
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            ip = forwarded.split(",")[0].strip() or ip
        elif request.client and request.client.host:
            ip = request.client.host
    clean_device = (device_id or "").strip()[:100]
    return f"{clean_device}:{ip}" if clean_device else f"ip:{ip}"
