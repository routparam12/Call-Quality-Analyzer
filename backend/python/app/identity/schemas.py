"""Pydantic schemas for identity & workspace administration."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.auth.schemas import EnterpriseEmail


class RoleSummary(BaseModel):
    id: str
    name: str
    description: str
    is_system: bool
    permissions: list[str]


class ProjectSummary(BaseModel):
    id: str
    org_id: str
    name: str
    slug: str
    description: str
    retention_days: int
    created_at: str


class CreateProjectRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: str = Field(default="", max_length=300)
    retention_days: int = Field(default=365, ge=30, le=3650)


class UpdateRetentionRequest(BaseModel):
    retention_days: int = Field(ge=30, le=3650)


class UserProjectMembership(BaseModel):
    project_id: str
    project_name: str
    role_id: str
    role_name: str


class UserSummary(BaseModel):
    id: str
    email: str
    full_name: str
    is_active: bool
    is_org_admin: bool
    mfa_enabled: bool
    auth_provider: str
    last_login_at: str | None = None
    created_at: str
    memberships: list[UserProjectMembership]


class UpdateUserRequest(BaseModel):
    is_active: bool | None = None
    is_org_admin: bool | None = None
    full_name: str | None = Field(default=None, min_length=2, max_length=120)


class AssignMembershipRequest(BaseModel):
    project_id: str
    role_id: str


class CreateInviteRequest(BaseModel):
    email: EnterpriseEmail
    full_name: str = Field(min_length=2, max_length=120)
    project_id: str | None = None
    role_id: str
    is_org_admin: bool = False


class InviteRecord(BaseModel):
    id: str
    email: str
    full_name: str
    project_id: str | None = None
    project_name: str | None = None
    role_id: str
    role_name: str
    is_org_admin: bool
    expires_at: str
    accepted_at: str | None = None
    created_at: str


class CreateInviteResponse(BaseModel):
    invite: InviteRecord
    invite_token: str
    invite_url: str
