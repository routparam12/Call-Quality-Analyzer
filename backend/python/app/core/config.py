"""Application configuration for KoralQA auth, RBAC, and project scoping."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


DEFAULT_DB_PATH = str(Path(__file__).resolve().parents[2] / "koralqa.db")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="KORALQA_",
        env_file=".env",
        extra="ignore",
    )

    app_name: str = "KoralQA Enterprise API"
    db_path: str = os.getenv("KORALQA_DB_PATH", DEFAULT_DB_PATH)

    # Auth provider selector: "local" | "oidc"
    auth_provider: str = os.getenv("KORALQA_AUTH_PROVIDER", "local")

    # JWT & Session settings
    jwt_secret: str = os.getenv("KORALQA_JWT_SECRET", "dev-pilot-secret-change-in-prod-32bytes-min")
    jwt_algorithm: str = "HS256"
    access_token_ttl_minutes: int = 15
    refresh_token_ttl_hours: int = 24 * 7
    idle_timeout_minutes: int = 30

    # Cookie settings
    refresh_cookie_name: str = "koralqa_refresh"
    refresh_cookie_secure: bool = False  # Set True behind HTTPS in production
    refresh_cookie_samesite: str = "lax"
    refresh_cookie_path: str = "/api/auth"

    # Rate limiting for login
    login_rate_limit_max_attempts: int = 5
    login_rate_limit_window_seconds: int = 300

    # Invite links
    invite_ttl_hours: int = 48
    public_app_url: str = os.getenv("KORALQA_PUBLIC_APP_URL", "http://localhost:3000")

    # OIDC placeholder configuration (for Entra ID / Okta)
    oidc_issuer_url: str = os.getenv("KORALQA_OIDC_ISSUER_URL", "")
    oidc_client_id: str = os.getenv("KORALQA_OIDC_CLIENT_ID", "")
    oidc_redirect_uri: str = os.getenv("KORALQA_OIDC_REDIRECT_URI", "")


@lru_cache
def get_settings() -> Settings:
    return Settings()
