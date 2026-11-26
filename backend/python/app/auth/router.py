"""Authentication routes: login, refresh rotation, logout, invite acceptance, me, MFA, SSO probe."""

from __future__ import annotations

import secrets
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.auth.provider import get_auth_provider
from app.auth.schemas import (
    AcceptInviteRequest,
    AuthTokenResponse,
    AuthUserProfile,
    LoginRequest,
    MfaSetupResponse,
    MfaVerifyRequest,
    ProviderInfoResponse,
)
from app.auth.service import AuthService, principal_to_profile
from app.core.config import get_settings
from app.core.security import AuthenticatedPrincipal, get_client_ip, get_current_user


router = APIRouter(prefix="/auth", tags=["auth"])


def _set_refresh_cookie(response: Response, raw_refresh: str) -> None:
    settings = get_settings()
    response.set_cookie(
        key=settings.refresh_cookie_name,
        value=raw_refresh,
        httponly=True,
        secure=settings.refresh_cookie_secure,
        samesite=settings.refresh_cookie_samesite,
        path=settings.refresh_cookie_path,
        max_age=settings.refresh_token_ttl_hours * 3600,
    )


def _clear_refresh_cookie(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=settings.refresh_cookie_name,
        path=settings.refresh_cookie_path,
    )


@router.get("/provider", response_model=ProviderInfoResponse)
async def auth_provider_info() -> ProviderInfoResponse:
    provider = get_auth_provider()
    settings = get_settings()
    sso_configured = bool(settings.oidc_issuer_url and settings.oidc_client_id)
    return ProviderInfoResponse(
        provider=provider.provider_name,
        supports_password_login=provider.supports_password_login(),
        sso_configured=sso_configured,
        sso_label="Microsoft Entra ID / Okta (OIDC)" if sso_configured else "Enterprise OIDC SSO (Configurable)",
    )


@router.get("/sso/authorize")
async def sso_authorize() -> dict[str, str]:
    provider = get_auth_provider()
    url = provider.get_sso_authorize_url(secrets.token_urlsafe(24))
    if not url:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="OIDC SSO is not configured for this pilot. Set KORALQA_AUTH_PROVIDER=oidc and OIDC env vars to enable Entra ID / Okta.",
        )
    return {"authorize_url": url}


@router.post("/login", response_model=AuthTokenResponse)
async def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
) -> AuthTokenResponse:
    token_response, raw_refresh = AuthService.login(
        email=payload.email,
        password=payload.password,
        totp_code=payload.totp_code,
        ip_address=get_client_ip(request),
        user_agent=request.headers.get("user-agent", ""),
    )
    _set_refresh_cookie(response, raw_refresh)
    return token_response


@router.post("/refresh", response_model=AuthTokenResponse)
async def refresh_session(request: Request, response: Response) -> AuthTokenResponse:
    settings = get_settings()
    raw_refresh = request.cookies.get(settings.refresh_cookie_name)
    token_response, new_refresh = AuthService.refresh(
        raw_refresh_token=raw_refresh,
        ip_address=get_client_ip(request),
        user_agent=request.headers.get("user-agent", ""),
    )
    _set_refresh_cookie(response, new_refresh)
    return token_response


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
) -> dict[str, str]:
    settings = get_settings()
    raw_refresh = request.cookies.get(settings.refresh_cookie_name)
    principal: AuthenticatedPrincipal | None = None
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        try:
            from app.core.security import decode_access_token, load_principal_from_db

            claims = decode_access_token(auth_header[7:].strip())
            principal = load_principal_from_db(claims["sub"], claims["sid"])
        except Exception:
            principal = None

    AuthService.logout(
        raw_refresh_token=raw_refresh,
        principal=principal,
        ip_address=get_client_ip(request),
    )
    _clear_refresh_cookie(response)
    return {"status": "logged_out"}


@router.post("/accept-invite", response_model=AuthTokenResponse)
async def accept_invite(
    payload: AcceptInviteRequest,
    request: Request,
    response: Response,
) -> AuthTokenResponse:
    token_response, raw_refresh = AuthService.accept_invite(
        token=payload.token,
        password=payload.password,
        full_name=payload.full_name,
        ip_address=get_client_ip(request),
        user_agent=request.headers.get("user-agent", ""),
    )
    _set_refresh_cookie(response, raw_refresh)
    return token_response


@router.get("/me", response_model=AuthUserProfile)
async def get_me(
    principal: AuthenticatedPrincipal = Depends(get_current_user),
) -> AuthUserProfile:
    return principal_to_profile(principal)


@router.post("/mfa/setup", response_model=MfaSetupResponse)
async def mfa_setup(
    principal: AuthenticatedPrincipal = Depends(get_current_user),
) -> MfaSetupResponse:
    secret, uri = AuthService.setup_totp(principal)
    return MfaSetupResponse(secret=secret, provisioning_uri=uri)


@router.post("/mfa/verify")
async def mfa_verify(
    payload: MfaVerifyRequest,
    request: Request,
    principal: AuthenticatedPrincipal = Depends(get_current_user),
) -> dict[str, bool]:
    AuthService.verify_and_enable_totp(principal, payload.code, get_client_ip(request))
    return {"mfa_enabled": True}
