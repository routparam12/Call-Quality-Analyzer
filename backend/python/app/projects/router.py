"""Project-scoped API routes (/projects/{project_id}/...) with shared RBAC enforcement."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request, Response

from app.core.security import ProjectAccessContext, get_client_ip, require_project
from app.projects.repository import ProjectRepository
from app.projects.schemas import (
    CreateCallRequest,
    CreateConnectorRequest,
    CreateReviewBatchRequest,
    CreateSpecRequest,
    OverrideVerdictRequest,
    UpdateCallStageRequest,
)


router = APIRouter(prefix="/projects/{project_id}", tags=["projects"])


@router.get("/calls")
async def list_project_calls(
    ctx: ProjectAccessContext = Depends(require_project("calls:read")),
) -> dict[str, Any]:
    return {
        "project_id": ctx.project_id,
        "role": ctx.role_name,
        "calls": ProjectRepository.list_calls(ctx.project_id),
    }


@router.post("/calls")
async def create_project_call(
    payload: CreateCallRequest,
    request: Request,
    ctx: ProjectAccessContext = Depends(require_project("calls:upload")),
) -> dict[str, Any]:
    call = ProjectRepository.create_call(
        project_id=ctx.project_id,
        data=payload.model_dump(),
        actor=ctx.principal,
        ip_address=get_client_ip(request),
    )
    return {"call": call}


@router.post("/calls/export")
async def export_project_calls(
    request: Request,
    ctx: ProjectAccessContext = Depends(require_project("exports:create")),
) -> Response:
    csv_text = ProjectRepository.export_calls_csv(
        project_id=ctx.project_id,
        actor=ctx.principal,
        ip_address=get_client_ip(request),
    )
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="koralqa-{ctx.project_id}-calls.csv"'
        },
    )


@router.post("/calls/{call_id}/audio-play")
async def play_call_audio(
    call_id: str,
    request: Request,
    ctx: ProjectAccessContext = Depends(require_project("audio:play")),
) -> dict[str, Any]:
    return ProjectRepository.play_audio(
        project_id=ctx.project_id,
        call_id=call_id,
        actor=ctx.principal,
        ip_address=get_client_ip(request),
    )


@router.patch("/calls/{call_id}/stage")
async def update_call_stage(
    call_id: str,
    payload: UpdateCallStageRequest,
    request: Request,
    ctx: ProjectAccessContext = Depends(require_project("reviews:submit")),
) -> dict[str, Any]:
    call = ProjectRepository.update_call_stage(
        project_id=ctx.project_id,
        call_id=call_id,
        workflow_stage=payload.workflow_stage,
        flag_status=payload.flag_status,
        review_batch_id=payload.review_batch_id,
        assigned_reviewer_name=payload.assigned_reviewer_name,
        actor=ctx.principal,
        ip_address=get_client_ip(request),
    )
    return {"call": call}


@router.post("/calls/{call_id}/override")
async def override_call_verdict(
    call_id: str,
    payload: OverrideVerdictRequest,
    request: Request,
    ctx: ProjectAccessContext = Depends(require_project("calls:override")),
) -> dict[str, Any]:
    call = ProjectRepository.override_verdict(
        project_id=ctx.project_id,
        call_id=call_id,
        verdict=payload.verdict,
        flag_status=payload.flag_status,
        workflow_stage=payload.workflow_stage,
        csa_score=payload.csa_score,
        reason=payload.reason,
        actor=ctx.principal,
        ip_address=get_client_ip(request),
    )
    return {"call": call}


@router.get("/review-batches")
async def list_review_batches(
    ctx: ProjectAccessContext = Depends(require_project("calls:read")),
) -> dict[str, Any]:
    return {"batches": ProjectRepository.list_review_batches(ctx.project_id)}


@router.post("/review-batches")
async def create_review_batch(
    payload: CreateReviewBatchRequest,
    request: Request,
    ctx: ProjectAccessContext = Depends(require_project("reviews:assign")),
) -> dict[str, Any]:
    batch = ProjectRepository.create_review_batch(
        project_id=ctx.project_id,
        name=payload.name,
        start_date=payload.start_date,
        end_date=payload.end_date,
        reviewer_ids=payload.reviewer_ids,
        actor=ctx.principal,
        ip_address=get_client_ip(request),
    )
    return {"batch": batch}


@router.get("/specs")
async def list_specs(
    ctx: ProjectAccessContext = Depends(require_project("specs:read")),
) -> dict[str, Any]:
    return {"specs": ProjectRepository.list_specs(ctx.project_id)}


@router.post("/specs")
async def create_spec(
    payload: CreateSpecRequest,
    request: Request,
    ctx: ProjectAccessContext = Depends(require_project("specs:manage")),
) -> dict[str, Any]:
    spec = ProjectRepository.create_spec(
        project_id=ctx.project_id,
        name=payload.name,
        version=payload.version,
        description=payload.description,
        criteria=payload.criteria,
        golden_call_ids=payload.golden_call_ids,
        actor=ctx.principal,
        ip_address=get_client_ip(request),
    )
    return {"spec": spec}


@router.get("/connectors")
async def list_connectors(
    ctx: ProjectAccessContext = Depends(require_project("connectors:read")),
) -> dict[str, Any]:
    return {"connectors": ProjectRepository.list_connectors(ctx.project_id)}


@router.post("/connectors")
async def create_connector(
    payload: CreateConnectorRequest,
    request: Request,
    ctx: ProjectAccessContext = Depends(require_project("connectors:manage")),
) -> dict[str, Any]:
    connector = ProjectRepository.create_connector(
        project_id=ctx.project_id,
        name=payload.name,
        provider_type=payload.provider_type,
        config=payload.config,
        actor=ctx.principal,
        ip_address=get_client_ip(request),
    )
    return {"connector": connector}
