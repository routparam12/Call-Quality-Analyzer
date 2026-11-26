"""
KoralQA Python Multi-Subagent Orchestrator + Enterprise Auth/RBAC/Audit API.
Re-exports the unified FastAPI app from `app.main` while preserving `/v1/orchestrate`.
"""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel

from app.main import app


class CallPayload(BaseModel):
    call_id: str
    csa_name: str
    customer_name: str
    transcript: str
    customer_tier: str = "Enterprise"


@dataclass
class SubagentSpec:
    key: str
    role: str
    focus: str


SUBAGENTS: list[SubagentSpec] = [
    SubagentSpec("abuse", "Abuse Analysis Subagent", "Verbal abuse, profanity, threats, SOP compliance breaches"),
    SubagentSpec("sentiment", "Sentiment Analysis Subagent", "Opening-to-closing polarity shift & CSA composure"),
    SubagentSpec("product", "Product Specialist Subagent", "Feature/billing accuracy, KB alignment, bug reports"),
    SubagentSpec("customer_supporter", "Customer Supporter Subagent", "Churn risk, unmet needs, proactive outreach draft"),
    SubagentSpec("csa_supporter", "CSA Supporter Subagent", "Empathy rubric, de-escalation wins, coaching drills"),
]


async def run_subagent(spec: SubagentSpec, payload: CallPayload) -> dict[str, Any]:
    await asyncio.sleep(0)
    return {
        "agent": spec.key,
        "role": spec.role,
        "call_id": payload.call_id,
        "focus": spec.focus,
        "status": "completed",
    }


@app.post("/v1/orchestrate")
async def orchestrate_call(payload: CallPayload) -> dict[str, Any]:
    subagent_results = await asyncio.gather(
        *(run_subagent(spec, payload) for spec in SUBAGENTS)
    )
    return {
        "call_id": payload.call_id,
        "subagents": {item["agent"]: item for item in subagent_results},
        "dual_reviews": ["csa_review", "user_review"],
        "priority_gate": "evaluated",
    }
