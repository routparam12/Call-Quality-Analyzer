"""Pydantic schemas for project-scoped QA operations."""

from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


WorkflowStage = Literal[
    "Uploaded",
    "Transcribing",
    "Analyzed",
    "Auto-cleared",
    "Needs review",
    "In review",
    "Done",
]


class CreateCallRequest(BaseModel):
    id: str | None = None
    batch_id: str = "BATCH-PILOT"
    file_name: str
    analyzed_at: str | None = None
    duration_sec: int = 180
    channel: str = "Inbound Voice"
    csa_name: str
    csa_id: str
    customer_name: str
    customer_tier: str = "Standard"
    workflow_stage: WorkflowStage = "Needs review"
    priority: str = "medium"
    flag_status: str = "open"
    customer_start_score: int = 0
    customer_end_score: int = 0
    abuse_flag: bool = False
    abuse_score: int = 0
    csa_score: int = 75
    satisfaction_index: int = 75
    verdict: str = ""
    payload: dict[str, Any] = Field(default_factory=dict)


class UpdateCallStageRequest(BaseModel):
    workflow_stage: WorkflowStage
    flag_status: str | None = None
    review_batch_id: str | None = None
    assigned_reviewer_name: str | None = None


class OverrideVerdictRequest(BaseModel):
    verdict: str = Field(min_length=3, max_length=500)
    flag_status: Literal["open", "reviewing", "resolved"] = "resolved"
    workflow_stage: WorkflowStage = "Done"
    csa_score: int | None = Field(default=None, ge=0, le=100)
    reason: str = Field(min_length=3, max_length=500)


class CreateReviewBatchRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    start_date: str
    end_date: str
    reviewer_ids: list[str] = Field(default_factory=list)


class CreateSpecRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    version: str = "v1.0"
    description: str = ""
    criteria: list[dict[str, Any]] = Field(default_factory=list)
    golden_call_ids: list[str] = Field(default_factory=list)


class CreateConnectorRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    provider_type: str = Field(min_length=2, max_length=60)
    config: dict[str, Any] = Field(default_factory=dict)
