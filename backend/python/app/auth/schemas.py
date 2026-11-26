"""Pydantic schemas for authentication endpoints."""

from __future__ import annotations

from typing import Annotated
from pydantic import AfterValidator, BaseModel, Field


def _validate_enterprise_email(value: str) -> str:
    v = value.strip().lower()
    if "@" not in v or "." not in v.split("@", 1)[1] or " " in v:
        raise ValueError("Invalid email address format.")
    return v


EnterpriseEmail = Annotated[str, AfterValidator(_validate_enterprise_email)]


class LoginRequest(BaseModel):
    email: EnterpriseEmail
    password: str = Field(min_length=1, max_length=256)
    totp_code: str | None = Field(default=None, max_length=12)


class AcceptInviteRequest(BaseModel):
    token: str = Field(min_length=8)
    password: str = Field(min_length=10, max_length=256)
    full_name: str | None = Field(default=None, min_length=2, max_length=120)


class ProjectMembershipView(BaseModel):
    project_id: str
    project_name: str
    project_slug: str
    role_id: str
    role_name: str
    permissions: list[str]


class AuthUserProfile(BaseModel):
    user_id: str
    org_id: str
    org_name: str
    email: str
    full_name: str
    is_org_admin: bool
    mfa_enabled: bool
    org_permissions: list[str]
    projects: list[ProjectMembershipView]


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    idle_timeout_minutes: int
    user: AuthUserProfile


class ProviderInfoResponse(BaseModel):
    provider: str
    supports_password_login: bool
    sso_configured: bool
    sso_label: str


class MfaSetupResponse(BaseModel):
    secret: str
    provisioning_uri: str


class MfaVerifyRequest(BaseModel):
    code: str = Field(min_length=6, max_length=8)
