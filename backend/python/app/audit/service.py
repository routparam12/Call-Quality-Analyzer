"""Append-only audit log writer and query service."""

from __future__ import annotations

import json
import sqlite3
import uuid
from typing import Any

from app.core.db import db_session, utcnow_iso


class AuditService:
    """Writes immutable compliance events to `audit_logs`."""

    @staticmethod
    def record(
        conn: sqlite3.Connection | None,
        *,
        org_id: str,
        action: str,
        actor_user_id: str | None = None,
        actor_email: str = "",
        project_id: str | None = None,
        resource_type: str = "",
        resource_id: str = "",
        status: str = "success",
        ip_address: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> str:
        event_id = f"aud_{uuid.uuid4().hex[:16]}"
        payload = json.dumps(metadata or {}, separators=(",", ":"))
        now = utcnow_iso()

        def _insert(c: sqlite3.Connection) -> None:
            c.execute(
                """
                INSERT INTO audit_logs (
                    id, org_id, project_id, actor_user_id, actor_email,
                    action, resource_type, resource_id, status, ip_address,
                    metadata_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    event_id,
                    org_id,
                    project_id,
                    actor_user_id,
                    actor_email,
                    action,
                    resource_type,
                    resource_id,
                    status,
                    ip_address,
                    payload,
                    now,
                ),
            )

        if conn is not None:
            _insert(conn)
        else:
            with db_session() as own_conn:
                _insert(own_conn)

        return event_id

    @staticmethod
    def list_logs(
        *,
        org_id: str,
        project_id: str | None = None,
        action: str | None = None,
        actor_email: str | None = None,
        limit: int = 100,
        offset: int = 0,
    ) -> tuple[list[dict[str, Any]], int]:
        clauses = ["org_id = ?"]
        params: list[Any] = [org_id]

        if project_id:
            clauses.append("project_id = ?")
            params.append(project_id)
        if action:
            clauses.append("action LIKE ?")
            params.append(f"%{action}%")
        if actor_email:
            clauses.append("actor_email LIKE ?")
            params.append(f"%{actor_email}%")

        where_sql = " AND ".join(clauses)

        with db_session() as conn:
            total = conn.execute(
                f"SELECT COUNT(*) AS cnt FROM audit_logs WHERE {where_sql}",
                params,
            ).fetchone()["cnt"]
            rows = conn.execute(
                f"""
                SELECT id, org_id, project_id, actor_user_id, actor_email,
                       action, resource_type, resource_id, status, ip_address,
                       metadata_json, created_at
                FROM audit_logs
                WHERE {where_sql}
                ORDER BY created_at DESC
                LIMIT ? OFFSET ?
                """,
                [*params, limit, offset],
            ).fetchall()

        items = [
            {
                "id": r["id"],
                "org_id": r["org_id"],
                "project_id": r["project_id"],
                "actor_user_id": r["actor_user_id"],
                "actor_email": r["actor_email"],
                "action": r["action"],
                "resource_type": r["resource_type"],
                "resource_id": r["resource_id"],
                "status": r["status"],
                "ip_address": r["ip_address"],
                "metadata": json.loads(r["metadata_json"] or "{}"),
                "created_at": r["created_at"],
            }
            for r in rows
        ]
        return items, int(total)
