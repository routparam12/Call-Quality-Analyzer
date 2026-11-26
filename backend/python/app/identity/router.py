"""Admin identity routes: users, roles, invites, projects, and project memberships."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from app.core.security import AuthenticatedPrincipal, get_client_ip, require
from app.identity.repository import IdentityRepository
from app.identity.schemas import (
    AssignMembershipRequest,
    CreateInviteRequest,
    CreateInviteResponse,
    CreateProjectRequest,
    InviteRecord,
    ProjectSummary,
    RoleSummary,
    UpdateRetentionRequest,
    UpdateUserRequest,
    UserSummary,
)


router = APIRouter(prefix="/identity", tags=["identity"])


@router.get("/roles", response_model=list[RoleSummary])
async def list_roles(
    _principal: AuthenticatedPrincipal = Depends(require("users:read")),
) -> list[RoleSummary]:
    return [RoleSummary(**r) for r in IdentityRepository.list_roles()]


@router.get("/projects", response_model=list[ProjectSummary])
async def list_projects(
    principal: AuthenticatedPrincipal = Depends(require("projects:read")),
) -> list[ProjectSummary]:
    return [ProjectSummary(**p) for p in IdentityRepository.list_projects(principal.org_id)]


@router.post("/projects", response_model=ProjectSummary)
async def create_project(
    payload: CreateProjectRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require("projects:manage")),
) -> ProjectSummary:
    project = IdentityRepository.create_project(
        org_id=principal.org_id,
        name=payload.name,
        description=payload.description,
        retention_days=payload.retention_days,
        actor=principal,
        ip_address=get_client_ip(request),
    )
    return ProjectSummary(**project)


@router.patch("/projects/{project_id}/retention", response_model=ProjectSummary)
async def update_project_retention(
    project_id: str,
    payload: UpdateRetentionRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require("retention:manage")),
) -> ProjectSummary:
    project = IdentityRepository.update_project_retention(
        org_id=principal.org_id,
        project_id=project_id,
        retention_days=payload.retention_days,
        actor=principal,
        ip_address=get_client_ip(request),
    )
    return ProjectSummary(**project)


@router.get("/users", response_model=list[UserSummary])
async def list_users(
    principal: AuthenticatedPrincipal = Depends(require("users:read")),
) -> list[UserSummary]:
    return [UserSummary(**u) for u in IdentityRepository.list_users(principal.org_id)]


@router.patch("/users/{user_id}", response_model=UserSummary)
async def update_user(
    user_id: str,
    payload: UpdateUserRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require("users:manage")),
) -> UserSummary:
    user = IdentityRepository.update_user(
        org_id=principal.org_id,
        user_id=user_id,
        is_active=payload.is_active,
        is_org_admin=payload.is_org_admin,
        full_name=payload.full_name,
        actor=principal,
        ip_address=get_client_ip(request),
    )
    return UserSummary(**user)


@router.put("/users/{user_id}/memberships", response_model=UserSummary)
async def assign_user_membership(
    user_id: str,
    payload: AssignMembershipRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require("users:manage")),
) -> UserSummary:
    user = IdentityRepository.assign_membership(
        org_id=principal.org_id,
        user_id=user_id,
        project_id=payload.project_id,
        role_id=payload.role_id,
        actor=principal,
        ip_address=get_client_ip(request),
    )
    return UserSummary(**user)


@router.delete("/users/{user_id}/memberships/{project_id}")
async def remove_user_membership(
    user_id: str,
    project_id: str,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require("users:manage")),
) -> dict[str, str]:
    IdentityRepository.remove_membership(
        org_id=principal.org_id,
        user_id=user_id,
        project_id=project_id,
        actor=principal,
        ip_address=get_client_ip(request),
    )
    return {"status": "removed"}


@router.get("/invites", response_model=list[InviteRecord])
async def list_invites(
    principal: AuthenticatedPrincipal = Depends(require("users:read")),
) -> list[InviteRecord]:
    return [InviteRecord(**i) for i in IdentityRepository.list_invites(principal.org_id)]


@router.post("/invites", response_model=CreateInviteResponse)
async def create_invite(
    payload: CreateInviteRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(require("invites:create")),
) -> CreateInviteResponse:
    created = IdentityRepository.create_invite(
        org_id=principal.org_id,
        email=payload.email,
        full_name=payload.full_name,
        project_id=payload.project_id,
        role_id=payload.role_id,
        is_org_admin=payload.is_org_admin,
        actor=principal,
        ip_address=get_client_ip(request),
    )
    return CreateInviteResponse(**created)
