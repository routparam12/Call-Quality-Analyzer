"""SQLite schema, connection management, and append-only audit triggers."""

from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator

from app.core.config import get_settings


ROLE_PERMISSIONS: dict[str, tuple[str, list[str]]] = {
    "Admin": (
        "Manage users, roles, connectors, retention, and view audit logs. No review work by default.",
        [
            "users:read",
            "users:manage",
            "roles:read",
            "roles:manage",
            "invites:create",
            "projects:read",
            "projects:manage",
            "connectors:read",
            "connectors:manage",
            "retention:manage",
            "audit:read",
            "calls:read",
        ],
    ),
    "QA Lead": (
        "Create specs and golden sets, upload batches, assign reviews, see everything in their project.",
        [
            "projects:read",
            "calls:read",
            "calls:upload",
            "specs:read",
            "specs:manage",
            "reviews:assign",
            "reviews:submit",
            "calls:override",
            "audio:play",
            "analytics:read",
            "exports:create",
            "connectors:read",
        ],
    ),
    "QA Reviewer": (
        "Open assigned calls, play audio, submit verdicts, override AI findings.",
        [
            "projects:read",
            "calls:read",
            "reviews:submit",
            "calls:override",
            "audio:play",
            "specs:read",
        ],
    ),
    "Analyst": (
        "Read-only dashboards, analytics, and exports.",
        [
            "projects:read",
            "calls:read",
            "analytics:read",
            "exports:create",
            "specs:read",
        ],
    ),
    "Auditor": (
        "Read-only access to audit logs, calls, and review history.",
        [
            "projects:read",
            "calls:read",
            "audit:read",
            "reviews:history",
            "analytics:read",
        ],
    ),
}

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS orgs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    retention_days INTEGER NOT NULL DEFAULT 365,
    created_at TEXT NOT NULL,
    UNIQUE(org_id, slug)
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
    email TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    password_hash TEXT NOT NULL DEFAULT '',
    auth_provider TEXT NOT NULL DEFAULT 'local',
    external_subject TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    is_org_admin INTEGER NOT NULL DEFAULT 0,
    mfa_enabled INTEGER NOT NULL DEFAULT 0,
    totp_secret TEXT,
    last_login_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS roles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    is_system INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission TEXT NOT NULL,
    PRIMARY KEY (role_id, permission)
);

CREATE TABLE IF NOT EXISTS project_memberships (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL,
    UNIQUE(user_id, project_id)
);

CREATE TABLE IF NOT EXISTS invites (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL,
    project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
    role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    is_org_admin INTEGER NOT NULL DEFAULT 0,
    token_hash TEXT NOT NULL UNIQUE,
    invited_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    expires_at TEXT NOT NULL,
    accepted_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash TEXT NOT NULL UNIQUE,
    family_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    last_activity_at TEXT NOT NULL,
    revoked_at TEXT,
    ip_address TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    project_id TEXT,
    actor_user_id TEXT,
    actor_email TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL DEFAULT '',
    resource_id TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'success',
    ip_address TEXT NOT NULL DEFAULT '',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS audit_logs_no_update
BEFORE UPDATE ON audit_logs
BEGIN
    SELECT RAISE(ABORT, 'audit_logs is append-only; updates are forbidden');
END;

CREATE TRIGGER IF NOT EXISTS audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
    SELECT RAISE(ABORT, 'audit_logs is append-only; deletes are forbidden');
END;

CREATE TABLE IF NOT EXISTS review_batches (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    reviewer_ids_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'active',
    created_by TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS specs (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    version TEXT NOT NULL DEFAULT 'v1.0',
    description TEXT NOT NULL DEFAULT '',
    criteria_json TEXT NOT NULL DEFAULT '[]',
    golden_call_ids_json TEXT NOT NULL DEFAULT '[]',
    updated_by TEXT,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS connectors (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    provider_type TEXT NOT NULL,
    config_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'connected',
    last_sync_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS calls (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    batch_id TEXT NOT NULL,
    review_batch_id TEXT REFERENCES review_batches(id) ON DELETE SET NULL,
    file_name TEXT NOT NULL,
    analyzed_at TEXT NOT NULL,
    duration_sec INTEGER NOT NULL DEFAULT 0,
    channel TEXT NOT NULL DEFAULT 'Inbound Voice',
    csa_name TEXT NOT NULL,
    csa_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_tier TEXT NOT NULL DEFAULT 'Standard',
    workflow_stage TEXT NOT NULL DEFAULT 'Analyzed',
    priority TEXT NOT NULL DEFAULT 'normal',
    flag_status TEXT NOT NULL DEFAULT 'open',
    assigned_reviewer_id TEXT,
    assigned_reviewer_name TEXT NOT NULL DEFAULT '',
    customer_start_score INTEGER NOT NULL DEFAULT 0,
    customer_end_score INTEGER NOT NULL DEFAULT 0,
    abuse_flag INTEGER NOT NULL DEFAULT 0,
    abuse_score INTEGER NOT NULL DEFAULT 0,
    csa_score INTEGER NOT NULL DEFAULT 0,
    satisfaction_index INTEGER NOT NULL DEFAULT 0,
    verdict TEXT NOT NULL DEFAULT '',
    override_reason TEXT,
    overridden_by TEXT,
    overridden_at TEXT,
    payload_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_memberships_user ON project_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_memberships_project ON project_memberships(project_id);
CREATE INDEX IF NOT EXISTS idx_calls_project ON calls(project_id);
CREATE INDEX IF NOT EXISTS idx_audit_org_created ON audit_logs(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_project_created ON audit_logs(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
"""


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection(db_path: str | None = None) -> sqlite3.Connection:
    path = db_path or get_settings().db_path
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


@contextmanager
def db_session(db_path: str | None = None) -> Iterator[sqlite3.Connection]:
    conn = get_connection(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: str | None = None) -> None:
    with db_session(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        # Ensure system roles and their permissions are always up to date
        for role_name, (description, perms) in ROLE_PERMISSIONS.items():
            role_id = f"role_{role_name.lower().replace(' ', '_')}"
            conn.execute(
                """
                INSERT INTO roles (id, name, description, is_system)
                VALUES (?, ?, ?, 1)
                ON CONFLICT(name) DO UPDATE SET description = excluded.description
                """,
                (role_id, role_name, description),
            )
            row = conn.execute("SELECT id FROM roles WHERE name = ?", (role_name,)).fetchone()
            actual_role_id = row["id"]
            conn.execute("DELETE FROM role_permissions WHERE role_id = ?", (actual_role_id,))
            conn.executemany(
                "INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)",
                [(actual_role_id, perm) for perm in perms],
            )
