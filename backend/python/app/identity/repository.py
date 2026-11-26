"""Identity repository enforcing last-admin safety, soft-disable, and project membership assignment."""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status

from app.audit.service import AuditService
from app.core.config import get_settings
from app.core.db import db_session, utcnow_iso
from app.core.security import AuthenticatedPrincipal, generate_opaque_token, hash_token


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    return slug or f"project-{uuid.uuid4().hex[:6]}"


class IdentityRepository:
    @staticmethod
    def list_roles() -> list[dict]:
        with db_session() as conn:
            roles = conn.execute(
                "SELECT id, name, description, is_system FROM roles ORDER BY is_system DESC, name ASC"
            ).fetchall()
            perms = conn.execute("SELECT role_id, permission FROM role_permissions").fetchall()

        perm_map: dict[str, list[str]] = {}
        for row in perms:
            perm_map.setdefault(row["role_id"], []).append(row["permission"])

        return [
            {
                "id": r["id"],
                "name": r["name"],
                "description": r["description"],
                "is_system": bool(r["is_system"]),
                "permissions": sorted(perm_map.get(r["id"], [])),
            }
            for r in roles
        ]

    @staticmethod
    def list_projects(org_id: str) -> list[dict]:
        with db_session() as conn:
            rows = conn.execute(
                """
                SELECT id, org_id, name, slug, description, retention_days, created_at
                FROM projects
                WHERE org_id = ?
                ORDER BY name ASC
                """,
                (org_id,),
            ).fetchall()
        return [dict(r) for r in rows]

    @staticmethod
    def create_project(
        *,
        org_id: str,
        name: str,
        description: str,
        retention_days: int,
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict:
        project_id = f"proj_{uuid.uuid4().hex[:10]}"
        slug = _slugify(name)
        now = utcnow_iso()
        with db_session() as conn:
            existing = conn.execute(
                "SELECT id FROM projects WHERE org_id = ? AND slug = ?",
                (org_id, slug),
            ).fetchone()
            if existing:
                slug = f"{slug}-{uuid.uuid4().hex[:4]}"

            conn.execute(
                """
                INSERT INTO projects (id, org_id, name, slug, description, retention_days, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (project_id, org_id, name.strip(), slug, description.strip(), retention_days, now),
            )
            AuditService.record(
                conn,
                org_id=org_id,
                project_id=project_id,
                actor_user_id=actor.user_id,
                actor_email=actor.email,
                action="project.created",
                resource_type="project",
                resource_id=project_id,
                ip_address=ip_address,
                metadata={"name": name.strip(), "retention_days": retention_days},
            )
            row = conn.execute(
                "SELECT id, org_id, name, slug, description, retention_days, created_at FROM projects WHERE id = ?",
                (project_id,),
            ).fetchone()
        return dict(row)

    @staticmethod
    def update_project_retention(
        *,
        org_id: str,
        project_id: str,
        retention_days: int,
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict:
        with db_session() as conn:
            row = conn.execute(
                "SELECT id, retention_days FROM projects WHERE id = ? AND org_id = ?",
                (project_id, org_id),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Project not found.")
            prev_days = row["retention_days"]
            conn.execute(
                "UPDATE projects SET retention_days = ? WHERE id = ?",
                (retention_days, project_id),
            )
            AuditService.record(
                conn,
                org_id=org_id,
                project_id=project_id,
                actor_user_id=actor.user_id,
                actor_email=actor.email,
                action="project.retention_updated",
                resource_type="project",
                resource_id=project_id,
                ip_address=ip_address,
                metadata={"previous_days": prev_days, "retention_days": retention_days},
            )
            updated = conn.execute(
                "SELECT id, org_id, name, slug, description, retention_days, created_at FROM projects WHERE id = ?",
                (project_id,),
            ).fetchone()
        return dict(updated)

    @staticmethod
    def list_users(org_id: str) -> list[dict]:
        with db_session() as conn:
            users = conn.execute(
                """
                SELECT id, email, full_name, is_active, is_org_admin,
                       mfa_enabled, auth_provider, last_login_at, created_at
                FROM users
                WHERE org_id = ?
                ORDER BY created_at ASC
                """,
                (org_id,),
            ).fetchall()
            memberships = conn.execute(
                """
                SELECT pm.user_id, pm.project_id, p.name AS project_name,
                       r.id AS role_id, r.name AS role_name
                FROM project_memberships pm
                JOIN projects p ON p.id = pm.project_id
                JOIN roles r ON r.id = pm.role_id
                WHERE p.org_id = ?
                """,
                (org_id,),
            ).fetchall()

        mem_map: dict[str, list[dict]] = {}
        for m in memberships:
            mem_map.setdefault(m["user_id"], []).append(
                {
                    "project_id": m["project_id"],
                    "project_name": m["project_name"],
                    "role_id": m["role_id"],
                    "role_name": m["role_name"],
                }
            )

        return [
            {
                "id": u["id"],
                "email": u["email"],
                "full_name": u["full_name"],
                "is_active": bool(u["is_active"]),
                "is_org_admin": bool(u["is_org_admin"]),
                "mfa_enabled": bool(u["mfa_enabled"]),
                "auth_provider": u["auth_provider"],
                "last_login_at": u["last_login_at"],
                "created_at": u["created_at"],
                "memberships": mem_map.get(u["id"], []),
            }
            for u in users
        ]

    @staticmethod
    def update_user(
        *,
        org_id: str,
        user_id: str,
        is_active: bool | None,
        is_org_admin: bool | None,
        full_name: str | None,
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict:
        with db_session() as conn:
            target = conn.execute(
                "SELECT id, email, full_name, is_active, is_org_admin FROM users WHERE id = ? AND org_id = ?",
                (user_id, org_id),
            ).fetchone()
            if not target:
                raise HTTPException(status_code=404, detail="User not found.")

            new_active = bool(target["is_active"]) if is_active is None else is_active
            new_admin = bool(target["is_org_admin"]) if is_org_admin is None else is_org_admin
            new_name = target["full_name"] if full_name is None else full_name.strip()

            # Last-admin protection: cannot disable or demote the last active org admin
            if target["is_org_admin"] and target["is_active"] and (not new_active or not new_admin):
                other_admins = conn.execute(
                    """
                    SELECT COUNT(*) AS cnt FROM users
                    WHERE org_id = ? AND id != ? AND is_active = 1 AND is_org_admin = 1
                    """,
                    (org_id, user_id),
                ).fetchone()["cnt"]
                if other_admins == 0:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Cannot disable or demote the last active administrator.",
                    )

            conn.execute(
                "UPDATE users SET is_active = ?, is_org_admin = ?, full_name = ? WHERE id = ?",
                (int(new_active), int(new_admin), new_name, user_id),
            )

            if not new_active:
                conn.execute(
                    "UPDATE sessions SET revoked_at = COALESCE(revoked_at, ?) WHERE user_id = ?",
                    (utcnow_iso(), user_id),
                )

            if bool(target["is_active"]) != new_active:
                AuditService.record(
                    conn,
                    org_id=org_id,
                    actor_user_id=actor.user_id,
                    actor_email=actor.email,
                    action="identity.user.status_changed",
                    resource_type="user",
                    resource_id=user_id,
                    ip_address=ip_address,
                    metadata={"target_email": target["email"], "is_active": new_active},
                )

            if bool(target["is_org_admin"]) != new_admin:
                AuditService.record(
                    conn,
                    org_id=org_id,
                    actor_user_id=actor.user_id,
                    actor_email=actor.email,
                    action="identity.role.changed",
                    resource_type="user",
                    resource_id=user_id,
                    ip_address=ip_address,
                    metadata={"target_email": target["email"], "is_org_admin": new_admin},
                )

        users = IdentityRepository.list_users(org_id)
        for u in users:
            if u["id"] == user_id:
                return u
        raise HTTPException(status_code=404, detail="User not found.")

    @staticmethod
    def assign_membership(
        *,
        org_id: str,
        user_id: str,
        project_id: str,
        role_id: str,
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict:
        with db_session() as conn:
            user = conn.execute(
                "SELECT id, email FROM users WHERE id = ? AND org_id = ?",
                (user_id, org_id),
            ).fetchone()
            if not user:
                raise HTTPException(status_code=404, detail="User not found.")

            project = conn.execute(
                "SELECT id, name FROM projects WHERE id = ? AND org_id = ?",
                (project_id, org_id),
            ).fetchone()
            if not project:
                raise HTTPException(status_code=404, detail="Project not found.")

            role = conn.execute(
                "SELECT id, name FROM roles WHERE id = ?",
                (role_id,),
            ).fetchone()
            if not role:
                raise HTTPException(status_code=404, detail="Role not found.")

            conn.execute(
                """
                INSERT INTO project_memberships (id, user_id, project_id, role_id, created_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(user_id, project_id) DO UPDATE SET role_id = excluded.role_id
                """,
                (f"pm_{uuid.uuid4().hex[:14]}", user_id, project_id, role_id, utcnow_iso()),
            )

            AuditService.record(
                conn,
                org_id=org_id,
                project_id=project_id,
                actor_user_id=actor.user_id,
                actor_email=actor.email,
                action="identity.role.changed",
                resource_type="project_membership",
                resource_id=f"{user_id}:{project_id}",
                ip_address=ip_address,
                metadata={
                    "target_email": user["email"],
                    "project_name": project["name"],
                    "role_name": role["name"],
                },
            )

        for u in IdentityRepository.list_users(org_id):
            if u["id"] == user_id:
                return u
        raise HTTPException(status_code=404, detail="User not found.")

    @staticmethod
    def remove_membership(
        *,
        org_id: str,
        user_id: str,
        project_id: str,
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> None:
        with db_session() as conn:
            conn.execute(
                "DELETE FROM project_memberships WHERE user_id = ? AND project_id = ?",
                (user_id, project_id),
            )
            AuditService.record(
                conn,
                org_id=org_id,
                project_id=project_id,
                actor_user_id=actor.user_id,
                actor_email=actor.email,
                action="identity.membership.removed",
                resource_type="project_membership",
                resource_id=f"{user_id}:{project_id}",
                ip_address=ip_address,
            )

    @staticmethod
    def list_invites(org_id: str) -> list[dict]:
        with db_session() as conn:
            rows = conn.execute(
                """
                SELECT i.id, i.email, i.full_name, i.project_id, p.name AS project_name,
                       i.role_id, r.name AS role_name, i.is_org_admin,
                       i.expires_at, i.accepted_at, i.created_at
                FROM invites i
                LEFT JOIN projects p ON p.id = i.project_id
                JOIN roles r ON r.id = i.role_id
                WHERE i.org_id = ?
                ORDER BY i.created_at DESC
                """,
                (org_id,),
            ).fetchall()
        return [
            {
                "id": r["id"],
                "email": r["email"],
                "full_name": r["full_name"],
                "project_id": r["project_id"],
                "project_name": r["project_name"],
                "role_id": r["role_id"],
                "role_name": r["role_name"],
                "is_org_admin": bool(r["is_org_admin"]),
                "expires_at": r["expires_at"],
                "accepted_at": r["accepted_at"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]

    @staticmethod
    def create_invite(
        *,
        org_id: str,
        email: str,
        full_name: str,
        project_id: str | None,
        role_id: str,
        is_org_admin: bool,
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict:
        settings = get_settings()
        raw_token = generate_opaque_token(28)
        token_hash = hash_token(raw_token)
        invite_id = f"inv_{uuid.uuid4().hex[:14]}"
        now = datetime.now(timezone.utc)
        expires_at = (now + timedelta(hours=settings.invite_ttl_hours)).isoformat()
        now_iso = now.isoformat()
        normalized_email = email.strip().lower()

        with db_session() as conn:
            role = conn.execute("SELECT id, name FROM roles WHERE id = ?", (role_id,)).fetchone()
            if not role:
                raise HTTPException(status_code=404, detail="Role not found.")

            project_name = None
            if project_id:
                project = conn.execute(
                    "SELECT id, name FROM projects WHERE id = ? AND org_id = ?",
                    (project_id, org_id),
                ).fetchone()
                if not project:
                    raise HTTPException(status_code=404, detail="Project not found.")
                project_name = project["name"]

            conn.execute(
                """
                INSERT INTO invites (
                    id, org_id, email, full_name, project_id, role_id,
                    is_org_admin, token_hash, invited_by, expires_at, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    invite_id,
                    org_id,
                    normalized_email,
                    full_name.strip(),
                    project_id,
                    role_id,
                    int(is_org_admin),
                    token_hash,
                    actor.user_id,
                    expires_at,
                    now_iso,
                ),
            )

            AuditService.record(
                conn,
                org_id=org_id,
                project_id=project_id,
                actor_user_id=actor.user_id,
                actor_email=actor.email,
                action="auth.invite.created",
                resource_type="invite",
                resource_id=invite_id,
                ip_address=ip_address,
                metadata={
                    "invited_email": normalized_email,
                    "role_name": role["name"],
                    "is_org_admin": is_org_admin,
                },
            )

        invite_record = {
            "id": invite_id,
            "email": normalized_email,
            "full_name": full_name.strip(),
            "project_id": project_id,
            "project_name": project_name,
            "role_id": role["id"],
            "role_name": role["name"],
            "is_org_admin": is_org_admin,
            "expires_at": expires_at,
            "accepted_at": None,
            "created_at": now_iso,
        }
        return {
            "invite": invite_record,
            "invite_token": raw_token,
            "invite_url": f"{settings.public_app_url}/?invite={raw_token}",
        }
