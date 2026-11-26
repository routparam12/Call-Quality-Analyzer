"""End-to-end tests for Auth, Refresh Rotation, RBAC, Project Scoping, PII Redaction, and Append-Only Audit."""

from __future__ import annotations

import sqlite3
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings
from app.core.db import db_session
from app.core.security import login_rate_limiter
from app.main import create_app
from scripts.seed_admin import seed_demo_workspace


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_koralqa.db"
    monkeypatch.setenv("KORALQA_DB_PATH", str(db_file))
    monkeypatch.setenv("KORALQA_AUTO_SEED_DEMO", "1")
    get_settings.cache_clear()
    login_rate_limiter._attempts.clear()

    seed_demo_workspace()
    app = create_app()
    with TestClient(app) as tc:
        yield tc
    get_settings.cache_clear()


def _login(client: TestClient, email: str, password: str):
    resp = client.post("/api/auth/login", json={"email": email, "password": password})
    return resp


def test_login_refresh_rotation_and_reuse_detection(client: TestClient):
    res = _login(client, "lead@bankqa.local", "PilotLead123!")
    assert res.status_code == 200
    data = res.json()
    assert data["access_token"]
    assert data["user"]["email"] == "lead@bankqa.local"
    first_cookie = res.cookies.get("koralqa_refresh")
    assert first_cookie

    # Rotate refresh token
    ref1 = client.post("/api/auth/refresh", cookies={"koralqa_refresh": first_cookie})
    assert ref1.status_code == 200
    second_cookie = ref1.cookies.get("koralqa_refresh")
    assert second_cookie and second_cookie != first_cookie

    # Replay old refresh token -> triggers family revocation (401)
    replay = client.post("/api/auth/refresh", cookies={"koralqa_refresh": first_cookie})
    assert replay.status_code == 401
    assert "reuse" in replay.json()["detail"].lower()

    # The newer token in the same family must now also be revoked!
    ref2 = client.post("/api/auth/refresh", cookies={"koralqa_refresh": second_cookie})
    assert ref2.status_code == 401


def test_idle_timeout_revokes_session(client: TestClient):
    res = _login(client, "reviewer@bankqa.local", "PilotReview123!")
    assert res.status_code == 200
    token = res.json()["access_token"]

    stale_time = (datetime.now(timezone.utc) - timedelta(minutes=45)).isoformat()
    with db_session() as conn:
        conn.execute("UPDATE sessions SET last_activity_at = ?", (stale_time,))

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 401


def test_login_rate_limiting_and_audit(client: TestClient):
    for _ in range(5):
        r = _login(client, "analyst@bankqa.local", "WrongPassword!")
        assert r.status_code == 401

    blocked = _login(client, "analyst@bankqa.local", "PilotAnalyst123!")
    assert blocked.status_code == 429

    admin_login = _login(client, "admin@bankqa.local", "PilotAdmin123!")
    admin_token = admin_login.json()["access_token"]
    logs = client.get(
        "/api/audit-logs?action=auth.login",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert logs.status_code == 200
    actions = [item["action"] for item in logs.json()["items"]]
    assert "auth.login.failed" in actions
    assert "auth.login.rate_limited" in actions


def test_invite_flow_and_one_time_acceptance(client: TestClient):
    admin_token = _login(client, "admin@bankqa.local", "PilotAdmin123!").json()["access_token"]
    inv_res = client.post(
        "/api/identity/invites",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "email": "new.reviewer@bankqa.local",
            "full_name": "Priya Verma",
            "project_id": "proj_cards",
            "role_id": "role_qa_reviewer",
            "is_org_admin": False,
        },
    )
    assert inv_res.status_code == 200
    invite_token = inv_res.json()["invite_token"]

    accept = client.post(
        "/api/auth/accept-invite",
        json={"token": invite_token, "password": "VeryStrongPassword99!"},
    )
    assert accept.status_code == 200
    assert accept.json()["user"]["email"] == "new.reviewer@bankqa.local"

    # Second use must fail with 409
    reuse = client.post(
        "/api/auth/accept-invite",
        json={"token": invite_token, "password": "AnotherPassword99!"},
    )
    assert reuse.status_code == 409


def test_rbac_project_isolation_pii_redaction_and_audio_audit(client: TestClient):
    admin_token = _login(client, "admin@bankqa.local", "PilotAdmin123!").json()["access_token"]
    reviewer_token = _login(client, "reviewer@bankqa.local", "PilotReview123!").json()["access_token"]
    analyst_token = _login(client, "analyst@bankqa.local", "PilotAnalyst123!").json()["access_token"]
    auditor_token = _login(client, "auditor@bankqa.local", "PilotAuditor123!").json()["access_token"]

    # Admin has no review/audio work by default
    admin_audio = client.post(
        "/api/projects/proj_cards/calls/c_1042/audio-play",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert admin_audio.status_code == 403

    # Reviewer cannot access Wealth Advisory (not a member)
    wealth_denied = client.get(
        "/api/projects/proj_wealth/calls",
        headers={"Authorization": f"Bearer {reviewer_token}"},
    )
    assert wealth_denied.status_code == 403

    # Reviewer sees redacted transcripts by default in Cards Support
    cards_res = client.get(
        "/api/projects/proj_cards/calls",
        headers={"Authorization": f"Bearer {reviewer_token}"},
    )
    assert cards_res.status_code == 200
    c1042 = next(c for c in cards_res.json()["calls"] if c["id"] == "c_1042")
    assert c1042["pii_redacted"] is True
    joined_text = " ".join(seg["text"] for seg in c1042["payload"]["transcript"])
    assert "4532 8810" not in joined_text
    assert "[REDACTED-CARD]" in joined_text
    assert "[REDACTED-EMAIL]" in joined_text

    # Reviewer plays audio -> authorized + unredacted transcript + audited
    play_res = client.post(
        "/api/projects/proj_cards/calls/c_1042/audio-play",
        headers={"Authorization": f"Bearer {reviewer_token}"},
    )
    assert play_res.status_code == 200
    assert play_res.json()["audio_authorized"] is True

    # Reviewer overrides verdict -> audited
    override_res = client.post(
        "/api/projects/proj_cards/calls/c_1042/override",
        headers={"Authorization": f"Bearer {reviewer_token}"},
        json={
            "verdict": "Confirmed Reg-E violation; coached CSA.",
            "flag_status": "resolved",
            "workflow_stage": "Done",
            "csa_score": 69,
            "reason": "Manual QA review verified missing 10-day disclosure.",
        },
    )
    assert override_res.status_code == 200
    assert override_res.json()["call"]["csa_score"] == 69

    # Analyst cannot play audio (403) but can export CSV (200)
    analyst_audio = client.post(
        "/api/projects/proj_cards/calls/c_1042/audio-play",
        headers={"Authorization": f"Bearer {analyst_token}"},
    )
    assert analyst_audio.status_code == 403
    export_res = client.post(
        "/api/projects/proj_cards/calls/export",
        headers={"Authorization": f"Bearer {analyst_token}"},
    )
    assert export_res.status_code == 200
    assert "c_1042" in export_res.text

    # Auditor can read audit logs (and sees audio.play, override, export)
    audit_res = client.get(
        "/api/audit-logs",
        headers={"Authorization": f"Bearer {auditor_token}"},
    )
    assert audit_res.status_code == 200
    actions = {item["action"] for item in audit_res.json()["items"]}
    assert {"audio.play", "call.verdict.overridden", "call.export"}.issubset(actions)


def test_last_admin_protection_and_append_only_audit_triggers(client: TestClient):
    admin_login = _login(client, "admin@bankqa.local", "PilotAdmin123!").json()
    admin_token = admin_login["access_token"]
    admin_id = admin_login["user"]["user_id"]

    # Cannot disable the last active admin
    disable_self = client.patch(
        f"/api/identity/users/{admin_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"is_active": False},
    )
    assert disable_self.status_code == 409

    # Verify audit_logs cannot be updated or deleted at DB level
    with pytest.raises(sqlite3.DatabaseError):
        with db_session() as conn:
            conn.execute("DELETE FROM audit_logs")
    with pytest.raises(sqlite3.DatabaseError):
        with db_session() as conn:
            conn.execute("UPDATE audit_logs SET action = 'tampered'")
