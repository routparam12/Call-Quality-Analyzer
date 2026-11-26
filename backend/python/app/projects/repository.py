"""Repository layer strictly filtering all queries by project_id and redacting PII by default."""

from __future__ import annotations

import csv
import io
import json
import re
import uuid
from typing import Any

from fastapi import HTTPException

from app.audit.service import AuditService
from app.core.db import db_session, utcnow_iso
from app.core.security import AuthenticatedPrincipal


_CARD_RE = re.compile(r"\b(?:\d[ -]*?){13,16}\b")
_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_PHONE_RE = re.compile(r"\b(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}\b")
_ACCT_RE = re.compile(r"\b(?:acct|account|ssn|routing)[\s:#-]*\d{4,12}\b", re.IGNORECASE)


def redact_pii_text(text: str) -> str:
    masked = _CARD_RE.sub("[REDACTED-CARD]", text)
    masked = _EMAIL_RE.sub("[REDACTED-EMAIL]", masked)
    masked = _PHONE_RE.sub("[REDACTED-PHONE]", masked)
    masked = _ACCT_RE.sub("[REDACTED-ACCOUNT]", masked)
    return masked


def redact_payload(payload: dict[str, Any]) -> dict[str, Any]:
    cloned = json.loads(json.dumps(payload))
    if isinstance(cloned.get("transcript"), list):
        for seg in cloned["transcript"]:
            if isinstance(seg, dict) and isinstance(seg.get("text"), str):
                seg["text"] = redact_pii_text(seg["text"])
    if isinstance(cloned.get("audioSummary"), str):
        cloned["audioSummary"] = redact_pii_text(cloned["audioSummary"])
    return cloned


def _row_to_call_dict(row: Any, *, include_unredacted: bool = False) -> dict[str, Any]:
    payload = json.loads(row["payload_json"] or "{}")
    if not include_unredacted:
        payload = redact_payload(payload)
    return {
        "id": row["id"],
        "project_id": row["project_id"],
        "batch_id": row["batch_id"],
        "review_batch_id": row["review_batch_id"],
        "file_name": row["file_name"],
        "analyzed_at": row["analyzed_at"],
        "duration_sec": row["duration_sec"],
        "channel": row["channel"],
        "csa_name": row["csa_name"],
        "csa_id": row["csa_id"],
        "customer_name": row["customer_name"],
        "customer_tier": row["customer_tier"],
        "workflow_stage": row["workflow_stage"],
        "priority": row["priority"],
        "flag_status": row["flag_status"],
        "assigned_reviewer_id": row["assigned_reviewer_id"],
        "assigned_reviewer_name": row["assigned_reviewer_name"],
        "customer_start_score": row["customer_start_score"],
        "customer_end_score": row["customer_end_score"],
        "abuse_flag": bool(row["abuse_flag"]),
        "abuse_score": row["abuse_score"],
        "csa_score": row["csa_score"],
        "satisfaction_index": row["satisfaction_index"],
        "verdict": row["verdict"],
        "override_reason": row["override_reason"],
        "overridden_by": row["overridden_by"],
        "overridden_at": row["overridden_at"],
        "pii_redacted": not include_unredacted,
        "payload": payload,
        "created_at": row["created_at"],
    }


class ProjectRepository:
    @staticmethod
    def list_calls(project_id: str) -> list[dict[str, Any]]:
        with db_session() as conn:
            rows = conn.execute(
                """
                SELECT * FROM calls
                WHERE project_id = ?
                ORDER BY created_at DESC
                """,
                (project_id,),
            ).fetchall()
        return [_row_to_call_dict(r, include_unredacted=False) for r in rows]

    @staticmethod
    def get_call(project_id: str, call_id: str, *, include_unredacted: bool = False) -> dict[str, Any]:
        with db_session() as conn:
            row = conn.execute(
                "SELECT * FROM calls WHERE project_id = ? AND id = ?",
                (project_id, call_id),
            ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Call not found in this project.")
        return _row_to_call_dict(row, include_unredacted=include_unredacted)

    @staticmethod
    def create_call(
        *,
        project_id: str,
        data: dict[str, Any],
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict[str, Any]:
        call_id = data.get("id") or f"c_{uuid.uuid4().hex[:6]}"
        now = utcnow_iso()
        with db_session() as conn:
            conn.execute(
                """
                INSERT INTO calls (
                    id, project_id, batch_id, review_batch_id, file_name, analyzed_at,
                    duration_sec, channel, csa_name, csa_id, customer_name, customer_tier,
                    workflow_stage, priority, flag_status, assigned_reviewer_id,
                    assigned_reviewer_name, customer_start_score, customer_end_score,
                    abuse_flag, abuse_score, csa_score, satisfaction_index, verdict,
                    payload_json, created_at
                )
                VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '', ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    call_id,
                    project_id,
                    data.get("batch_id", "BATCH-PILOT"),
                    data["file_name"],
                    data.get("analyzed_at") or now,
                    int(data.get("duration_sec", 180)),
                    data.get("channel", "Inbound Voice"),
                    data["csa_name"],
                    data["csa_id"],
                    data["customer_name"],
                    data.get("customer_tier", "Standard"),
                    data.get("workflow_stage", "Needs review"),
                    data.get("priority", "medium"),
                    data.get("flag_status", "open"),
                    int(data.get("customer_start_score", 0)),
                    int(data.get("customer_end_score", 0)),
                    int(bool(data.get("abuse_flag", False))),
                    int(data.get("abuse_score", 0)),
                    int(data.get("csa_score", 75)),
                    int(data.get("satisfaction_index", 75)),
                    data.get("verdict", ""),
                    json.dumps(data.get("payload", {})),
                    now,
                ),
            )
            AuditService.record(
                conn,
                org_id=actor.org_id,
                project_id=project_id,
                actor_user_id=actor.user_id,
                actor_email=actor.email,
                action="call.uploaded",
                resource_type="call",
                resource_id=call_id,
                ip_address=ip_address,
                metadata={"file_name": data["file_name"], "batch_id": data.get("batch_id", "BATCH-PILOT")},
            )
        return ProjectRepository.get_call(project_id, call_id, include_unredacted=False)

    @staticmethod
    def update_call_stage(
        *,
        project_id: str,
        call_id: str,
        workflow_stage: str,
        flag_status: str | None,
        review_batch_id: str | None,
        assigned_reviewer_name: str | None,
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict[str, Any]:
        with db_session() as conn:
            existing = conn.execute(
                "SELECT id, workflow_stage, flag_status, review_batch_id, assigned_reviewer_name FROM calls WHERE project_id = ? AND id = ?",
                (project_id, call_id),
            ).fetchone()
            if not existing:
                raise HTTPException(status_code=404, detail="Call not found in this project.")

            new_flag = flag_status if flag_status is not None else existing["flag_status"]
            new_batch = review_batch_id if review_batch_id is not None else existing["review_batch_id"]
            new_reviewer = (
                assigned_reviewer_name
                if assigned_reviewer_name is not None
                else existing["assigned_reviewer_name"]
            )

            conn.execute(
                """
                UPDATE calls
                SET workflow_stage = ?, flag_status = ?, review_batch_id = ?, assigned_reviewer_name = ?
                WHERE project_id = ? AND id = ?
                """,
                (workflow_stage, new_flag, new_batch, new_reviewer, project_id, call_id),
            )
            AuditService.record(
                conn,
                org_id=actor.org_id,
                project_id=project_id,
                actor_user_id=actor.user_id,
                actor_email=actor.email,
                action="call.stage_updated",
                resource_type="call",
                resource_id=call_id,
                ip_address=ip_address,
                metadata={
                    "previous_stage": existing["workflow_stage"],
                    "workflow_stage": workflow_stage,
                    "review_batch_id": new_batch,
                },
            )
        return ProjectRepository.get_call(project_id, call_id, include_unredacted=False)

    @staticmethod
    def play_audio(
        *,
        project_id: str,
        call_id: str,
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict[str, Any]:
        call = ProjectRepository.get_call(project_id, call_id, include_unredacted=True)
        AuditService.record(
            None,
            org_id=actor.org_id,
            project_id=project_id,
            actor_user_id=actor.user_id,
            actor_email=actor.email,
            action="audio.play",
            resource_type="call",
            resource_id=call_id,
            ip_address=ip_address,
            metadata={"file_name": call["file_name"]},
        )
        return {
            "call_id": call_id,
            "project_id": project_id,
            "audio_authorized": True,
            "unredacted_transcript": call["payload"].get("transcript", []),
            "waveform": call["payload"].get("waveform", []),
        }

    @staticmethod
    def override_verdict(
        *,
        project_id: str,
        call_id: str,
        verdict: str,
        flag_status: str,
        workflow_stage: str,
        csa_score: int | None,
        reason: str,
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict[str, Any]:
        now = utcnow_iso()
        with db_session() as conn:
            existing = conn.execute(
                "SELECT id, verdict, csa_score, flag_status FROM calls WHERE project_id = ? AND id = ?",
                (project_id, call_id),
            ).fetchone()
            if not existing:
                raise HTTPException(status_code=404, detail="Call not found in this project.")

            new_score = existing["csa_score"] if csa_score is None else csa_score
            conn.execute(
                """
                UPDATE calls
                SET verdict = ?, flag_status = ?, workflow_stage = ?, csa_score = ?,
                    override_reason = ?, overridden_by = ?, overridden_at = ?
                WHERE project_id = ? AND id = ?
                """,
                (
                    verdict.strip(),
                    flag_status,
                    workflow_stage,
                    new_score,
                    reason.strip(),
                    actor.email,
                    now,
                    project_id,
                    call_id,
                ),
            )
            AuditService.record(
                conn,
                org_id=actor.org_id,
                project_id=project_id,
                actor_user_id=actor.user_id,
                actor_email=actor.email,
                action="call.verdict.overridden",
                resource_type="call",
                resource_id=call_id,
                ip_address=ip_address,
                metadata={
                    "previous_verdict": existing["verdict"],
                    "new_verdict": verdict.strip(),
                    "previous_score": existing["csa_score"],
                    "new_score": new_score,
                    "reason": reason.strip(),
                },
            )
        return ProjectRepository.get_call(project_id, call_id, include_unredacted=False)

    @staticmethod
    def export_calls_csv(
        *,
        project_id: str,
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> str:
        calls = ProjectRepository.list_calls(project_id)
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(
            [
                "Call ID",
                "Project ID",
                "CSA Name",
                "Customer Name",
                "Customer Tier",
                "Stage",
                "Priority",
                "Cust Start",
                "Cust End",
                "Abuse Flag",
                "CSA Score",
                "Satisfaction Index",
                "Reviewer",
                "Verdict",
            ]
        )
        for c in calls:
            writer.writerow(
                [
                    c["id"],
                    c["project_id"],
                    c["csa_name"],
                    c["customer_name"],
                    c["customer_tier"],
                    c["workflow_stage"],
                    c["priority"],
                    c["customer_start_score"],
                    c["customer_end_score"],
                    int(c["abuse_flag"]),
                    c["csa_score"],
                    c["satisfaction_index"],
                    c["assigned_reviewer_name"],
                    c["verdict"],
                ]
            )
        AuditService.record(
            None,
            org_id=actor.org_id,
            project_id=project_id,
            actor_user_id=actor.user_id,
            actor_email=actor.email,
            action="call.export",
            resource_type="export",
            resource_id=project_id,
            ip_address=ip_address,
            metadata={"row_count": len(calls), "format": "csv"},
        )
        return buf.getvalue()

    @staticmethod
    def list_review_batches(project_id: str) -> list[dict[str, Any]]:
        with db_session() as conn:
            rows = conn.execute(
                """
                SELECT rb.*, COUNT(c.id) AS call_count
                FROM review_batches rb
                LEFT JOIN calls c ON c.review_batch_id = rb.id AND c.project_id = rb.project_id
                WHERE rb.project_id = ?
                GROUP BY rb.id
                ORDER BY rb.created_at DESC
                """,
                (project_id,),
            ).fetchall()
        return [
            {
                "id": r["id"],
                "project_id": r["project_id"],
                "name": r["name"],
                "start_date": r["start_date"],
                "end_date": r["end_date"],
                "reviewer_ids": json.loads(r["reviewer_ids_json"] or "[]"),
                "status": r["status"],
                "call_count": r["call_count"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]

    @staticmethod
    def create_review_batch(
        *,
        project_id: str,
        name: str,
        start_date: str,
        end_date: str,
        reviewer_ids: list[str],
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict[str, Any]:
        batch_id = f"rb_{uuid.uuid4().hex[:10]}"
        now = utcnow_iso()
        with db_session() as conn:
            conn.execute(
                """
                INSERT INTO review_batches (
                    id, project_id, name, start_date, end_date,
                    reviewer_ids_json, status, created_by, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
                """,
                (
                    batch_id,
                    project_id,
                    name.strip(),
                    start_date,
                    end_date,
                    json.dumps(reviewer_ids),
                    actor.user_id,
                    now,
                ),
            )
            AuditService.record(
                conn,
                org_id=actor.org_id,
                project_id=project_id,
                actor_user_id=actor.user_id,
                actor_email=actor.email,
                action="review_batch.created",
                resource_type="review_batch",
                resource_id=batch_id,
                ip_address=ip_address,
                metadata={"name": name.strip(), "reviewers": len(reviewer_ids)},
            )
        return {
            "id": batch_id,
            "project_id": project_id,
            "name": name.strip(),
            "start_date": start_date,
            "end_date": end_date,
            "reviewer_ids": reviewer_ids,
            "status": "active",
            "call_count": 0,
            "created_at": now,
        }

    @staticmethod
    def list_specs(project_id: str) -> list[dict[str, Any]]:
        with db_session() as conn:
            rows = conn.execute(
                "SELECT * FROM specs WHERE project_id = ? ORDER BY updated_at DESC",
                (project_id,),
            ).fetchall()
        return [
            {
                "id": r["id"],
                "project_id": r["project_id"],
                "name": r["name"],
                "version": r["version"],
                "description": r["description"],
                "criteria": json.loads(r["criteria_json"] or "[]"),
                "golden_call_ids": json.loads(r["golden_call_ids_json"] or "[]"),
                "updated_by": r["updated_by"],
                "updated_at": r["updated_at"],
            }
            for r in rows
        ]

    @staticmethod
    def create_spec(
        *,
        project_id: str,
        name: str,
        version: str,
        description: str,
        criteria: list[dict[str, Any]],
        golden_call_ids: list[str],
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict[str, Any]:
        spec_id = f"spec_{uuid.uuid4().hex[:10]}"
        now = utcnow_iso()
        with db_session() as conn:
            conn.execute(
                """
                INSERT INTO specs (
                    id, project_id, name, version, description,
                    criteria_json, golden_call_ids_json, updated_by, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    spec_id,
                    project_id,
                    name.strip(),
                    version.strip(),
                    description.strip(),
                    json.dumps(criteria),
                    json.dumps(golden_call_ids),
                    actor.email,
                    now,
                ),
            )
            AuditService.record(
                conn,
                org_id=actor.org_id,
                project_id=project_id,
                actor_user_id=actor.user_id,
                actor_email=actor.email,
                action="spec.created",
                resource_type="spec",
                resource_id=spec_id,
                ip_address=ip_address,
                metadata={"name": name.strip(), "version": version.strip()},
            )
        return {
            "id": spec_id,
            "project_id": project_id,
            "name": name.strip(),
            "version": version.strip(),
            "description": description.strip(),
            "criteria": criteria,
            "golden_call_ids": golden_call_ids,
            "updated_by": actor.email,
            "updated_at": now,
        }

    @staticmethod
    def list_connectors(project_id: str) -> list[dict[str, Any]]:
        with db_session() as conn:
            rows = conn.execute(
                "SELECT * FROM connectors WHERE project_id = ? ORDER BY created_at DESC",
                (project_id,),
            ).fetchall()
        return [
            {
                "id": r["id"],
                "project_id": r["project_id"],
                "name": r["name"],
                "provider_type": r["provider_type"],
                "config": json.loads(r["config_json"] or "{}"),
                "status": r["status"],
                "last_sync_at": r["last_sync_at"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]

    @staticmethod
    def create_connector(
        *,
        project_id: str,
        name: str,
        provider_type: str,
        config: dict[str, Any],
        actor: AuthenticatedPrincipal,
        ip_address: str,
    ) -> dict[str, Any]:
        conn_id = f"conn_{uuid.uuid4().hex[:10]}"
        now = utcnow_iso()
        with db_session() as conn:
            conn.execute(
                """
                INSERT INTO connectors (
                    id, project_id, name, provider_type, config_json,
                    status, last_sync_at, created_at
                )
                VALUES (?, ?, ?, ?, ?, 'connected', ?, ?)
                """,
                (conn_id, project_id, name.strip(), provider_type.strip(), json.dumps(config), now, now),
            )
            AuditService.record(
                conn,
                org_id=actor.org_id,
                project_id=project_id,
                actor_user_id=actor.user_id,
                actor_email=actor.email,
                action="connector.created",
                resource_type="connector",
                resource_id=conn_id,
                ip_address=ip_address,
                metadata={"name": name.strip(), "provider_type": provider_type.strip()},
            )
        return {
            "id": conn_id,
            "project_id": project_id,
            "name": name.strip(),
            "provider_type": provider_type.strip(),
            "config": config,
            "status": "connected",
            "last_sync_at": now,
            "created_at": now,
        }
