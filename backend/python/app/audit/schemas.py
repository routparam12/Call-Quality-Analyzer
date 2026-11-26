"""Pydantic schemas for audit log responses."""

from __future__ import annotations

from typing import Any
from pydantic import BaseModel


class AuditLogEntry(BaseModel):
    id: str
    org_id: str
    project_id: str | None = None
    actor_user_id: str | None = None
    actor_email: str
    action: str
    resource_type: str
    resource_id: str
    status: str
    ip_address: str
    metadata: dict[str, Any]
    created_at: str


class AuditLogListResponse(BaseModel):
    items: list[AuditLogEntry]
    total: int
    limit: int
    offset: int
