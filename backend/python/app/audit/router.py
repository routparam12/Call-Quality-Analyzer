"""Audit log API routes (Admin and Auditor only)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.audit.schemas import AuditLogListResponse
from app.audit.service import AuditService
from app.core.security import AuthenticatedPrincipal, require


router = APIRouter(prefix="/audit-logs", tags=["audit"])


@router.get("", response_model=AuditLogListResponse)
async def get_audit_logs(
    project_id: str | None = Query(default=None),
    action: str | None = Query(default=None),
    actor_email: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    principal: AuthenticatedPrincipal = Depends(require("audit:read")),
) -> AuditLogListResponse:
    items, total = AuditService.list_logs(
        org_id=principal.org_id,
        project_id=project_id,
        action=action,
        actor_email=actor_email,
        limit=limit,
        offset=offset,
    )
    return AuditLogListResponse(items=items, total=total, limit=limit, offset=offset)
