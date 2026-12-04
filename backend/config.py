"""Application configuration loaded from backend/.env and environment variables."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import dotenv_values

BACKEND_ROOT = Path(__file__).resolve().parent

PRICING_INR = {
    "bw": {"label": "Black & White", "rate": 2},
    "color": {"label": "Colour", "rate": 5},
}

SIDES = {
    "single": {"label": "Single-sided", "pagesPerSheet": 1},
    "double": {"label": "Double-sided", "pagesPerSheet": 2},
}

ALLOWED_PAPER_SIZES = ("A4", "A3", "LETTER", "LEGAL")
ALLOWED_ORIENTATIONS = ("auto", "portrait", "landscape")


@dataclass
class Config:
    host: str = "127.0.0.1"
    port: int = 5000
    debug: bool = False
    frontend_origins: list[str] = field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )
    agent_api_token: str = ""
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""
    max_file_mb: int = 10
    max_pages: int = 100
    max_copies: int = 50
    max_printed_pages: int = 500
    file_retention_hours: float = 24.0
    db_path: Path = BACKEND_ROOT / "data" / "smartprint.db"
    uploads_dir: Path = BACKEND_ROOT / "uploads"

    @property
    def max_file_bytes(self) -> int:
        return self.max_file_mb * 1024 * 1024

    @property
    def razorpay_configured(self) -> bool:
        return bool(self.razorpay_key_id and self.razorpay_key_secret)


def _get_val(env_file_values: dict[str, str], key: str, default: str = "") -> str:
    # Process environment overrides .env file (handy for tests and deployment).
    if key in os.environ:
        return os.environ[key]
    return env_file_values.get(key, default)


def _parse_bool(raw: str) -> bool:
    return raw.strip().lower() in ("1", "true", "yes")


def _parse_int(raw: str, default: int, low: int, high: int) -> int:
    try:
        value = int(raw)
    except (TypeError, ValueError):
        return default
    return max(low, min(high, value))


def _parse_float(raw: str, default: float, low: float, high: float) -> float:
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return default
    return max(low, min(high, value))


def load_config(env_path: Path | None = None) -> Config:
    target = env_path or (BACKEND_ROOT / ".env")
    file_vals = {k: v for k, v in dotenv_values(target).items() if v is not None}

    origins_raw = _get_val(
        file_vals,
        "FRONTEND_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    )
    origins = [o.strip().rstrip("/") for o in origins_raw.split(",") if o.strip()]

    return Config(
        host=_get_val(file_vals, "HOST", "127.0.0.1").strip() or "127.0.0.1",
        port=_parse_int(_get_val(file_vals, "PORT", "5000"), 5000, 1024, 65535),
        debug=_parse_bool(_get_val(file_vals, "FLASK_DEBUG", "false")),
        frontend_origins=origins,
        agent_api_token=_get_val(file_vals, "AGENT_API_TOKEN", "").strip(),
        razorpay_key_id=_get_val(file_vals, "RAZORPAY_KEY_ID", "").strip(),
        razorpay_key_secret=_get_val(file_vals, "RAZORPAY_KEY_SECRET", "").strip(),
        razorpay_webhook_secret=_get_val(file_vals, "RAZORPAY_WEBHOOK_SECRET", "").strip(),
        max_file_mb=_parse_int(_get_val(file_vals, "MAX_FILE_MB", "10"), 10, 1, 100),
        max_pages=_parse_int(_get_val(file_vals, "MAX_PAGES", "100"), 100, 1, 2000),
        max_copies=_parse_int(_get_val(file_vals, "MAX_COPIES", "50"), 50, 1, 500),
        max_printed_pages=_parse_int(
            _get_val(file_vals, "MAX_PRINTED_PAGES", "500"), 500, 1, 10000
        ),
        file_retention_hours=_parse_float(
            _get_val(file_vals, "FILE_RETENTION_HOURS", "24"), 24.0, 0.0, 720.0
        ),
    )
