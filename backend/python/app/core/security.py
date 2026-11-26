"""Security primitives: Argon2 hashing, JWT tokens, RBAC dependencies, project scoping, and rate limiting."""

from __future__ import annotations

import hashlib
import secrets
import time
from collections import defaultdict, deque
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Callable

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, Path, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.audit.service import AuditService
from app.core.config import get_settings
from app.core.db import ROLE_PERMISSIONS, db_session, utcnow_iso


_password_hasher = PasswordHasher()
_bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    if not password_hash:
        return False
    try:
        return _password_hasher.verify(password_hash, password)
    except (VerifyMismatchError, Exception):
        return False


def generate_opaque_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_access_token(
    *,
    user_id: str,
    org_id: str,
    email: str,
    session_id: str,
) -> tuple[str, int]:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    ttl_seconds = settings.access_token_ttl_minutes * 60
    exp = now + timedelta(seconds=ttl_seconds)
    payload = {
        "sub": user_id,
        "org_id": org_id,
        "email": email,
        "sid": session_id,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    token = jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)
    return token, ttl_seconds


def decode_access_token(token: str) -> dict:
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
        )
        if payload.get("type") != "access":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token type.",
            )
        return payload
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Access token expired.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access token.",
        ) from exc


class LoginRateLimiter:
    """In-memory sliding-window rate limiter for failed login attempts."""

    def __init__(self) -> None:
        self._attempts: dict[str, deque[float]] = defaultdict(deque)

    def _prune(self, key: str, now: float, window: int) -> None:
        q = self._attempts[key]
        cutoff = now - window
        while q and q[0] < cutoff:
            q.popleft()

    def check(self, ip: str, email: str) -> tuple[bool, int]:
        settings = get_settings()
        now = time.monotonic()
        window = settings.login_rate_limit_window_seconds
        max_attempts = settings.login_rate_limit_max_attempts
        checks = [
            (f"email:{email.lower()}", max_attempts),
            (f"ip:{ip}", max_attempts * 4),
        ]
        for key, limit in checks:
            self._prune(key, now, window)
            if len(self._attempts[key]) >= limit:
                retry_after = max(1, int(window - (now - self._attempts[key][0])))
                return False, retry_after
        return True, 0

    def record_failure(self, ip: str, email: str) -> None:
        now = time.monotonic()
        self._attempts[f"ip:{ip}"].append(now)
        self._attempts[f"email:{email.lower()}"].append(now)

    def reset(self, ip: str, email: str) -> None:
        self._attempts.pop(f"ip:{ip}", None)
        self._attempts.pop(f"email:{email.lower()}", None)


login_rate_limiter = LoginRateLimiter()


@dataclass
class ProjectRoleBinding:
    project_id: str
    project_name: str
    project_slug: str
    role_id: str
    role_name: str
    permissions: set[str] = field(default_factory=set)


@dataclass
class AuthenticatedPrincipal:
    user_id: str
    org_id: str
    org_name: str
    email: str
    full_name: str
    is_org_admin: bool
    mfa_enabled: bool
    session_id: str
    org_permissions: set[str] = field(default_factory=set)
    project_roles: dict[str, ProjectRoleBinding] = field(default_factory=dict)

    def permissions_for_project(self, project_id: str | None) -> set[str]:
        if project_id is None:
            perms = set(self.org_permissions)
            for binding in self.project_roles.values():
                perms |= binding.permissions
            return perms
        binding = self.project_roles.get(project_id)
        if binding:
            return set(self.org_permissions) | binding.permissions
        return set(self.org_permissions)

    def has_permission(self, permission: str, project_id: str | None = None) -> bool:
        if project_id is not None:
            # Org admins can manage org/project administration,
            # while project memberships govern QA operations within a project.
            if permission in self.org_permissions and self.is_org_admin:
                return True
            binding = self.project_roles.get(project_id)
            return binding is not None and permission in binding.permissions
        return permission in self.org_permissions


@dataclass
class ProjectAccessContext:
    principal: AuthenticatedPrincipal
    project_id: str
    role_name: str
    permissions: set[str]


def load_principal_from_db(user_id: str, session_id: str) -> AuthenticatedPrincipal | None:
    settings = get_settings()
    with db_session() as conn:
        user = conn.execute(
            """
            SELECT u.id, u.org_id, u.email, u.full_name, u.is_active,
                   u.is_org_admin, u.mfa_enabled, o.name AS org_name
            FROM users u
            JOIN orgs o ON o.id = u.org_id
            WHERE u.id = ?
            """,
            (user_id,),
        ).fetchone()
        if not user or not user["is_active"]:
            return None

        session = conn.execute(
            """
            SELECT id, expires_at, last_activity_at, revoked_at
            FROM sessions
            WHERE id = ? AND user_id = ?
            """,
            (session_id, user_id),
        ).fetchone()
        if not session or session["revoked_at"] is not None:
            return None

        now = datetime.now(timezone.utc)
        expires_at = datetime.fromisoformat(session["expires_at"])
        if expires_at <= now:
            return None

        last_activity = datetime.fromisoformat(session["last_activity_at"])
        if now - last_activity > timedelta(minutes=settings.idle_timeout_minutes):
            conn.execute(
                "UPDATE sessions SET revoked_at = ? WHERE id = ?",
                (utcnow_iso(), session_id),
            )
            return None

        conn.execute(
            "UPDATE sessions SET last_activity_at = ? WHERE id = ?",
            (utcnow_iso(), session_id),
        )

        # Load project memberships + role permissions
        rows = conn.execute(
            """
            SELECT pm.project_id, p.name AS project_name, p.slug AS project_slug,
                   r.id AS role_id, r.name AS role_name, rp.permission
            FROM project_memberships pm
            JOIN projects p ON p.id = pm.project_id
            JOIN roles r ON r.id = pm.role_id
            LEFT JOIN role_permissions rp ON rp.role_id = r.id
            WHERE pm.user_id = ?
            """,
            (user_id,),
        ).fetchall()

        project_roles: dict[str, ProjectRoleBinding] = {}
        for row in rows:
            pid = row["project_id"]
            if pid not in project_roles:
                project_roles[pid] = ProjectRoleBinding(
                    project_id=pid,
                    project_name=row["project_name"],
                    project_slug=row["project_slug"],
                    role_id=row["role_id"],
                    role_name=row["role_name"],
                )
            if row["permission"]:
                project_roles[pid].permissions.add(row["permission"])

        org_permissions: set[str] = set()
        if user["is_org_admin"]:
            org_permissions = set(ROLE_PERMISSIONS["Admin"][1])
            # Org admins can view all org projects in project switcher
            all_projects = conn.execute(
                "SELECT id, name, slug FROM projects WHERE org_id = ?",
                (user["org_id"],),
            ).fetchall()
            for proj in all_projects:
                if proj["id"] not in project_roles:
                    project_roles[proj["id"]] = ProjectRoleBinding(
                        project_id=proj["id"],
                        project_name=proj["name"],
                        project_slug=proj["slug"],
                        role_id="role_admin",
                        role_name="Admin",
                        permissions=set(ROLE_PERMISSIONS["Admin"][1]),
                    )
        else:
            # Grant org-level audit:read if user holds Auditor role on any project
            for binding in project_roles.values():
                if "audit:read" in binding.permissions:
                    org_permissions.add("audit:read")

        return AuthenticatedPrincipal(
            user_id=user["id"],
            org_id=user["org_id"],
            org_name=user["org_name"],
            email=user["email"],
            full_name=user["full_name"],
            is_org_admin=bool(user["is_org_admin"]),
            mfa_enabled=bool(user["mfa_enabled"]),
            session_id=session_id,
            org_permissions=org_permissions,
            project_roles=project_roles,
        )


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> AuthenticatedPrincipal:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )
    payload = decode_access_token(credentials.credentials)
    principal = load_principal_from_db(payload["sub"], payload["sid"])
    if principal is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired, idle timed out, or account disabled.",
        )
    return principal


def require(permission: str) -> Callable[..., AuthenticatedPrincipal]:
    """Dependency enforcing an org-level or global permission."""

    async def _dependency(
        request: Request,
        principal: AuthenticatedPrincipal = Depends(get_current_user),
    ) -> AuthenticatedPrincipal:
        if not principal.has_permission(permission):
            AuditService.record(
                None,
                org_id=principal.org_id,
                actor_user_id=principal.user_id,
                actor_email=principal.email,
                action="rbac.permission_denied",
                resource_type="permission",
                resource_id=permission,
                status="denied",
                ip_address=get_client_ip(request),
                metadata={"path": str(request.url.path)},
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Missing required permission: {permission}",
            )
        return principal

    return _dependency


def require_project(permission: str) -> Callable[..., ProjectAccessContext]:
    """Shared dependency enforcing project membership AND permission on /projects/{project_id}/..."""

    async def _dependency(
        request: Request,
        project_id: str = Path(..., description="Scoped project ID"),
        principal: AuthenticatedPrincipal = Depends(get_current_user),
    ) -> ProjectAccessContext:
        binding = principal.project_roles.get(project_id)
        if binding is None:
            AuditService.record(
                None,
                org_id=principal.org_id,
                project_id=project_id,
                actor_user_id=principal.user_id,
                actor_email=principal.email,
                action="project.access_denied",
                resource_type="project",
                resource_id=project_id,
                status="denied",
                ip_address=get_client_ip(request),
                metadata={"required_permission": permission},
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have access to this project.",
            )

        if not principal.has_permission(permission, project_id=project_id):
            AuditService.record(
                None,
                org_id=principal.org_id,
                project_id=project_id,
                actor_user_id=principal.user_id,
                actor_email=principal.email,
                action="rbac.permission_denied",
                resource_type="permission",
                resource_id=permission,
                status="denied",
                ip_address=get_client_ip(request),
                metadata={"role": binding.role_name, "path": str(request.url.path)},
            )
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{binding.role_name}' lacks permission '{permission}'.",
            )

        return ProjectAccessContext(
            principal=principal,
            project_id=project_id,
            role_name=binding.role_name,
            permissions=binding.permissions,
        )

    return _dependency
