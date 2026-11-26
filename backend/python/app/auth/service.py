"""Authentication service: sessions, rotating refresh tokens, invite acceptance, MFA."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pyotp
from fastapi import HTTPException, status

from app.audit.service import AuditService
from app.auth.provider import get_auth_provider
from app.auth.schemas import AuthTokenResponse, AuthUserProfile, ProjectMembershipView
from app.core.config import get_settings
from app.core.db import db_session, utcnow_iso
from app.core.security import (
    AuthenticatedPrincipal,
    create_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    load_principal_from_db,
    login_rate_limiter,
)


def principal_to_profile(principal: AuthenticatedPrincipal) -> AuthUserProfile:
    projects = [
        ProjectMembershipView(
            project_id=b.project_id,
            project_name=b.project_name,
            project_slug=b.project_slug,
            role_id=b.role_id,
            role_name=b.role_name,
            permissions=sorted(b.permissions),
        )
        for b in principal.project_roles.values()
    ]
    projects.sort(key=lambda p: p.project_name.lower())
    return AuthUserProfile(
        user_id=principal.user_id,
        org_id=principal.org_id,
        org_name=principal.org_name,
        email=principal.email,
        full_name=principal.full_name,
        is_org_admin=principal.is_org_admin,
        mfa_enabled=principal.mfa_enabled,
        org_permissions=sorted(principal.org_permissions),
        projects=projects,
    )


class AuthService:
    @staticmethod
    def _issue_session_and_tokens(
        *,
        user_id: str,
        org_id: str,
        email: str,
        ip_address: str,
        user_agent: str,
        family_id: str | None = None,
    ) -> tuple[AuthTokenResponse, str]:
        settings = get_settings()
        session_id = f"ses_{uuid.uuid4().hex[:16]}"
        fam_id = family_id or f"fam_{uuid.uuid4().hex[:16]}"
        raw_refresh = generate_opaque_token(40)
        refresh_hash = hash_token(raw_refresh)
        now = datetime.now(timezone.utc)
        expires_at = (now + timedelta(hours=settings.refresh_token_ttl_hours)).isoformat()
        now_iso = now.isoformat()

        with db_session() as conn:
            conn.execute(
                """
                INSERT INTO sessions (
                    id, user_id, refresh_token_hash, family_id,
                    expires_at, last_activity_at, revoked_at,
                    ip_address, user_agent, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
                """,
                (
                    session_id,
                    user_id,
                    refresh_hash,
                    fam_id,
                    expires_at,
                    now_iso,
                    ip_address,
                    user_agent[:250],
                    now_iso,
                ),
            )
            conn.execute(
                "UPDATE users SET last_login_at = ? WHERE id = ?",
                (now_iso, user_id),
            )

        access_token, ttl_seconds = create_access_token(
            user_id=user_id,
            org_id=org_id,
            email=email,
            session_id=session_id,
        )
        principal = load_principal_from_db(user_id, session_id)
        if principal is None:
            raise HTTPException(status_code=500, detail="Failed to load user session.")

        return (
            AuthTokenResponse(
                access_token=access_token,
                expires_in=ttl_seconds,
                idle_timeout_minutes=settings.idle_timeout_minutes,
                user=principal_to_profile(principal),
            ),
            raw_refresh,
        )

    @staticmethod
    def login(
        *,
        email: str,
        password: str,
        totp_code: str | None,
        ip_address: str,
        user_agent: str,
    ) -> tuple[AuthTokenResponse, str]:
        allowed, retry_after = login_rate_limiter.check(ip_address, email)
        if not allowed:
            AuditService.record(
                None,
                org_id="org_default",
                actor_email=email.strip().lower(),
                action="auth.login.rate_limited",
                resource_type="session",
                status="denied",
                ip_address=ip_address,
                metadata={"retry_after_seconds": retry_after},
            )
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Too many failed login attempts. Retry in {retry_after} seconds.",
                headers={"Retry-After": str(retry_after)},
            )

        provider = get_auth_provider()
        if not provider.supports_password_login():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Password login is disabled; sign in with enterprise SSO.",
            )

        result = provider.authenticate_password(email, password, totp_code)
        if not result.success:
            if result.mfa_required:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="MFA_REQUIRED",
                    headers={"X-MFA-Required": "true"},
                )
            login_rate_limiter.record_failure(ip_address, email)
            AuditService.record(
                None,
                org_id=result.org_id or "org_default",
                actor_user_id=result.user_id,
                actor_email=result.email,
                action="auth.login.failed",
                resource_type="session",
                status="failed",
                ip_address=ip_address,
                metadata={"reason": result.failure_reason},
            )
            if result.failure_reason == "account_disabled":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Your account has been disabled by an administrator.",
                )
            if result.failure_reason == "invalid_mfa_code":
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid MFA verification code.",
                )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password.",
            )

        login_rate_limiter.reset(ip_address, email)
        assert result.user_id and result.org_id
        token_response, raw_refresh = AuthService._issue_session_and_tokens(
            user_id=result.user_id,
            org_id=result.org_id,
            email=result.email,
            ip_address=ip_address,
            user_agent=user_agent,
        )
        AuditService.record(
            None,
            org_id=result.org_id,
            actor_user_id=result.user_id,
            actor_email=result.email,
            action="auth.login.success",
            resource_type="session",
            status="success",
            ip_address=ip_address,
            metadata={"provider": provider.provider_name},
        )
        return token_response, raw_refresh

    @staticmethod
    def refresh(
        *,
        raw_refresh_token: str | None,
        ip_address: str,
        user_agent: str,
    ) -> tuple[AuthTokenResponse, str]:
        if not raw_refresh_token:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing refresh token cookie.",
            )

        settings = get_settings()
        token_hash = hash_token(raw_refresh_token)
        now = datetime.now(timezone.utc)

        error_status: int | None = None
        error_detail: str = ""

        with db_session() as conn:
            row = conn.execute(
                """
                SELECT s.id, s.user_id, s.family_id, s.expires_at, s.last_activity_at,
                       s.revoked_at, u.org_id, u.email, u.is_active
                FROM sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.refresh_token_hash = ?
                """,
                (token_hash,),
            ).fetchone()

            if not row:
                error_status = status.HTTP_401_UNAUTHORIZED
                error_detail = "Invalid refresh session."
            elif row["revoked_at"] is not None:
                # Token reuse detected: revoke the entire token family immediately (commit before raising!)
                conn.execute(
                    "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE family_id = ?",
                    (utcnow_iso(), row["family_id"]),
                )
                AuditService.record(
                    conn,
                    org_id=row["org_id"],
                    actor_user_id=row["user_id"],
                    actor_email=row["email"],
                    action="auth.refresh.reuse_detected",
                    resource_type="session",
                    resource_id=row["family_id"],
                    status="denied",
                    ip_address=ip_address,
                )
                error_status = status.HTTP_401_UNAUTHORIZED
                error_detail = "Refresh token reuse detected. Session family revoked."
            elif not row["is_active"]:
                conn.execute(
                    "UPDATE sessions SET revoked_at = ? WHERE id = ?",
                    (utcnow_iso(), row["id"]),
                )
                error_status = status.HTTP_403_FORBIDDEN
                error_detail = "Account disabled."
            else:
                expires_at = datetime.fromisoformat(row["expires_at"])
                last_activity = datetime.fromisoformat(row["last_activity_at"])
                if expires_at <= now or (now - last_activity > timedelta(minutes=settings.idle_timeout_minutes)):
                    conn.execute(
                        "UPDATE sessions SET revoked_at = ? WHERE id = ?",
                        (utcnow_iso(), row["id"]),
                    )
                    error_status = status.HTTP_401_UNAUTHORIZED
                    error_detail = "Session expired due to timeout."
                else:
                    # Rotate: revoke current session and issue a successor in the same family
                    conn.execute(
                        "UPDATE sessions SET revoked_at = ? WHERE id = ?",
                        (utcnow_iso(), row["id"]),
                    )

        if error_status is not None:
            raise HTTPException(status_code=error_status, detail=error_detail)

        return AuthService._issue_session_and_tokens(
            user_id=row["user_id"],
            org_id=row["org_id"],
            email=row["email"],
            ip_address=ip_address,
            user_agent=user_agent,
            family_id=row["family_id"],
        )

    @staticmethod
    def logout(*, raw_refresh_token: str | None, principal: AuthenticatedPrincipal | None, ip_address: str) -> None:
        with db_session() as conn:
            if raw_refresh_token:
                conn.execute(
                    "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE refresh_token_hash = ?",
                    (utcnow_iso(), hash_token(raw_refresh_token)),
                )
            if principal:
                conn.execute(
                    "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?",
                    (utcnow_iso(), principal.session_id),
                )
                AuditService.record(
                    conn,
                    org_id=principal.org_id,
                    actor_user_id=principal.user_id,
                    actor_email=principal.email,
                    action="auth.logout",
                    resource_type="session",
                    resource_id=principal.session_id,
                    status="success",
                    ip_address=ip_address,
                )

    @staticmethod
    def accept_invite(
        *,
        token: str,
        password: str,
        full_name: str | None,
        ip_address: str,
        user_agent: str,
    ) -> tuple[AuthTokenResponse, str]:
        token_hash = hash_token(token.strip())
        now = datetime.now(timezone.utc)
        now_iso = now.isoformat()

        with db_session() as conn:
            invite = conn.execute(
                """
                SELECT id, org_id, email, full_name, project_id, role_id,
                       is_org_admin, expires_at, accepted_at
                FROM invites
                WHERE token_hash = ?
                """,
                (token_hash,),
            ).fetchone()

            if not invite:
                raise HTTPException(status_code=404, detail="Invite link is invalid.")
            if invite["accepted_at"] is not None:
                raise HTTPException(status_code=409, detail="Invite link has already been used.")
            if datetime.fromisoformat(invite["expires_at"]) <= now:
                raise HTTPException(status_code=410, detail="Invite link has expired.")

            existing_user = conn.execute(
                "SELECT id FROM users WHERE lower(email) = ?",
                (invite["email"].lower(),),
            ).fetchone()

            pw_hash = hash_password(password)
            chosen_name = (full_name or invite["full_name"]).strip()

            if existing_user:
                user_id = existing_user["id"]
                conn.execute(
                    """
                    UPDATE users
                    SET password_hash = ?, full_name = ?, is_active = 1,
                        is_org_admin = MAX(is_org_admin, ?)
                    WHERE id = ?
                    """,
                    (pw_hash, chosen_name, invite["is_org_admin"], user_id),
                )
            else:
                user_id = f"usr_{uuid.uuid4().hex[:14]}"
                conn.execute(
                    """
                    INSERT INTO users (
                        id, org_id, email, full_name, password_hash,
                        auth_provider, is_active, is_org_admin, mfa_enabled, created_at
                    )
                    VALUES (?, ?, ?, ?, ?, 'local', 1, ?, 0, ?)
                    """,
                    (
                        user_id,
                        invite["org_id"],
                        invite["email"].lower(),
                        chosen_name,
                        pw_hash,
                        invite["is_org_admin"],
                        now_iso,
                    ),
                )

            if invite["project_id"]:
                conn.execute(
                    """
                    INSERT INTO project_memberships (id, user_id, project_id, role_id, created_at)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(user_id, project_id) DO UPDATE SET role_id = excluded.role_id
                    """,
                    (
                        f"pm_{uuid.uuid4().hex[:14]}",
                        user_id,
                        invite["project_id"],
                        invite["role_id"],
                        now_iso,
                    ),
                )

            conn.execute(
                "UPDATE invites SET accepted_at = ? WHERE id = ?",
                (now_iso, invite["id"]),
            )
            AuditService.record(
                conn,
                org_id=invite["org_id"],
                project_id=invite["project_id"],
                actor_user_id=user_id,
                actor_email=invite["email"].lower(),
                action="auth.invite.accepted",
                resource_type="invite",
                resource_id=invite["id"],
                status="success",
                ip_address=ip_address,
            )

        return AuthService._issue_session_and_tokens(
            user_id=user_id,
            org_id=invite["org_id"],
            email=invite["email"].lower(),
            ip_address=ip_address,
            user_agent=user_agent,
        )

    @staticmethod
    def setup_totp(principal: AuthenticatedPrincipal) -> tuple[str, str]:
        secret = pyotp.random_base32()
        with db_session() as conn:
            conn.execute(
                "UPDATE users SET totp_secret = ? WHERE id = ?",
                (secret, principal.user_id),
            )
        uri = pyotp.TOTP(secret).provisioning_uri(
            name=principal.email,
            issuer_name="KoralQA Enterprise",
        )
        return secret, uri

    @staticmethod
    def verify_and_enable_totp(principal: AuthenticatedPrincipal, code: str, ip_address: str) -> None:
        with db_session() as conn:
            row = conn.execute(
                "SELECT totp_secret FROM users WHERE id = ?",
                (principal.user_id,),
            ).fetchone()
            if not row or not row["totp_secret"]:
                raise HTTPException(status_code=400, detail="MFA setup has not been initialized.")
            if not pyotp.TOTP(row["totp_secret"]).verify(code.strip(), valid_window=1):
                raise HTTPException(status_code=400, detail="Invalid verification code.")
            conn.execute(
                "UPDATE users SET mfa_enabled = 1 WHERE id = ?",
                (principal.user_id,),
            )
            AuditService.record(
                conn,
                org_id=principal.org_id,
                actor_user_id=principal.user_id,
                actor_email=principal.email,
                action="auth.mfa.enabled",
                resource_type="user",
                resource_id=principal.user_id,
                status="success",
                ip_address=ip_address,
            )
