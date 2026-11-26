"""AuthProvider abstraction allowing config-driven switch between Local and OIDC SSO."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from urllib.parse import urlencode

import pyotp

from app.core.config import get_settings
from app.core.db import db_session
from app.core.security import verify_password


@dataclass
class AuthResult:
    success: bool
    user_id: str | None = None
    org_id: str | None = None
    email: str = ""
    failure_reason: str = ""
    mfa_required: bool = False


class AuthProvider(ABC):
    """Pluggable authentication provider interface (mirrors STT/LLM provider pattern)."""

    provider_name: str

    @abstractmethod
    def supports_password_login(self) -> bool:
        """Whether email/password login is enabled."""

    @abstractmethod
    def authenticate_password(
        self,
        email: str,
        password: str,
        totp_code: str | None = None,
    ) -> AuthResult:
        """Authenticate a user with credentials."""

    @abstractmethod
    def get_sso_authorize_url(self, state: str) -> str | None:
        """Return OIDC/SAML redirect URL if SSO is configured."""


class LocalAuthProvider(AuthProvider):
    """Local pilot authentication using Argon2id password hashes and optional TOTP MFA."""

    provider_name = "local"

    def supports_password_login(self) -> bool:
        return True

    def authenticate_password(
        self,
        email: str,
        password: str,
        totp_code: str | None = None,
    ) -> AuthResult:
        normalized_email = email.strip().lower()
        with db_session() as conn:
            row = conn.execute(
                """
                SELECT id, org_id, email, password_hash, is_active, mfa_enabled, totp_secret
                FROM users
                WHERE lower(email) = ?
                """,
                (normalized_email,),
            ).fetchone()

        if not row:
            return AuthResult(success=False, email=normalized_email, failure_reason="invalid_credentials")

        if not row["is_active"]:
            return AuthResult(
                success=False,
                user_id=row["id"],
                org_id=row["org_id"],
                email=row["email"],
                failure_reason="account_disabled",
            )

        if not verify_password(password, row["password_hash"]):
            return AuthResult(
                success=False,
                user_id=row["id"],
                org_id=row["org_id"],
                email=row["email"],
                failure_reason="invalid_credentials",
            )

        if row["mfa_enabled"] and row["totp_secret"]:
            if not totp_code:
                return AuthResult(
                    success=False,
                    user_id=row["id"],
                    org_id=row["org_id"],
                    email=row["email"],
                    failure_reason="mfa_required",
                    mfa_required=True,
                )
            totp = pyotp.TOTP(row["totp_secret"])
            if not totp.verify(totp_code.strip(), valid_window=1):
                return AuthResult(
                    success=False,
                    user_id=row["id"],
                    org_id=row["org_id"],
                    email=row["email"],
                    failure_reason="invalid_mfa_code",
                )

        return AuthResult(
            success=True,
            user_id=row["id"],
            org_id=row["org_id"],
            email=row["email"],
        )

    def get_sso_authorize_url(self, state: str) -> str | None:
        return None


class OIDCAuthProvider(AuthProvider):
    """Enterprise OIDC SSO provider (Microsoft Entra ID / Okta) drop-in replacement."""

    provider_name = "oidc"

    def supports_password_login(self) -> bool:
        return False

    def authenticate_password(
        self,
        email: str,
        password: str,
        totp_code: str | None = None,
    ) -> AuthResult:
        return AuthResult(
            success=False,
            email=email,
            failure_reason="password_login_disabled_in_sso_mode",
        )

    def get_sso_authorize_url(self, state: str) -> str | None:
        settings = get_settings()
        if not settings.oidc_issuer_url or not settings.oidc_client_id:
            return None
        params = urlencode(
            {
                "client_id": settings.oidc_client_id,
                "response_type": "code",
                "scope": "openid profile email",
                "redirect_uri": settings.oidc_redirect_uri or f"{settings.public_app_url}/auth/sso/callback",
                "state": state,
            }
        )
        base = settings.oidc_issuer_url.rstrip("/")
        return f"{base}/oauth2/v2.0/authorize?{params}"


def get_auth_provider() -> AuthProvider:
    settings = get_settings()
    if settings.auth_provider.lower() == "oidc":
        return OIDCAuthProvider()
    return LocalAuthProvider()
