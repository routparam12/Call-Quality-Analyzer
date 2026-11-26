"""CLI bootstrap script to create the first Admin and optional pilot workspace data.

Usage:
    python -m scripts.seed_admin --email admin@bank.com --password "StrongPassword123!" --name "Alex Morgan"
    python -m scripts.seed_admin --demo
"""

from __future__ import annotations

import argparse
import json
import sys
import uuid
from pathlib import Path

# Allow running directly as `python scripts/seed_admin.py` as well as `python -m scripts.seed_admin`
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.audit.service import AuditService
from app.core.db import db_session, init_db, utcnow_iso
from app.core.security import hash_password


def create_first_admin(
    *,
    email: str,
    password: str,
    full_name: str = "Workspace Admin",
    org_name: str = "FinBank QA",
    org_slug: str = "finbank",
) -> str:
    init_db()
    now = utcnow_iso()
    normalized_email = email.strip().lower()

    with db_session() as conn:
        org = conn.execute("SELECT id FROM orgs WHERE slug = ?", (org_slug,)).fetchone()
        if org:
            org_id = org["id"]
        else:
            org_id = "org_default"
            conn.execute(
                "INSERT INTO orgs (id, name, slug, created_at) VALUES (?, ?, ?, ?)",
                (org_id, org_name, org_slug, now),
            )

        existing = conn.execute(
            "SELECT id FROM users WHERE lower(email) = ?",
            (normalized_email,),
        ).fetchone()
        if existing:
            return existing["id"]

        user_id = f"usr_{uuid.uuid4().hex[:14]}"
        conn.execute(
            """
            INSERT INTO users (
                id, org_id, email, full_name, password_hash,
                auth_provider, is_active, is_org_admin, mfa_enabled, created_at
            )
            VALUES (?, ?, ?, ?, ?, 'local', 1, 1, 0, ?)
            """,
            (user_id, org_id, normalized_email, full_name.strip(), hash_password(password), now),
        )
        AuditService.record(
            conn,
            org_id=org_id,
            actor_user_id=user_id,
            actor_email=normalized_email,
            action="bootstrap.admin_created",
            resource_type="user",
            resource_id=user_id,
            metadata={"via": "cli_seed_admin"},
        )
    return user_id


def seed_demo_workspace() -> None:
    """Populate realistic pilot org, projects, role accounts, review batches, specs, connectors, and calls."""
    init_db()
    now = utcnow_iso()

    with db_session() as conn:
        org_id = "org_default"
        conn.execute(
            "INSERT OR IGNORE INTO orgs (id, name, slug, created_at) VALUES (?, ?, ?, ?)",
            (org_id, "FinBank", "finbank", now),
        )

        projects = [
            (
                "proj_cards",
                "Cards Support",
                "cards-support",
                "Consumer & commercial credit card servicing, disputes, and fraud escalations.",
                365,
            ),
            (
                "proj_wealth",
                "Wealth Advisory",
                "wealth-advisory",
                "High-net-worth advisory desk & wire transfer compliance monitoring.",
                730,
            ),
            (
                "proj_mortgage",
                "Mortgage Desk",
                "mortgage-desk",
                "Newly onboarded line of business ready for initial batch upload.",
                365,
            ),
        ]
        for pid, pname, pslug, pdesc, ret in projects:
            conn.execute(
                """
                INSERT OR IGNORE INTO projects (id, org_id, name, slug, description, retention_days, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (pid, org_id, pname, pslug, pdesc, ret, now),
            )

        pilot_users = [
            ("usr_admin", "admin@bankqa.local", "Elena Vance", "PilotAdmin123!", True, None),
            ("usr_lead", "lead@bankqa.local", "Ananya Sen", "PilotLead123!", False, "role_qa_lead"),
            ("usr_reviewer", "reviewer@bankqa.local", "Kabir Malhotra", "PilotReview123!", False, "role_qa_reviewer"),
            ("usr_analyst", "analyst@bankqa.local", "Maya Patel", "PilotAnalyst123!", False, "role_analyst"),
            ("usr_auditor", "auditor@bankqa.local", "Marcus Thorne", "PilotAuditor123!", False, "role_auditor"),
        ]

        for uid, email, name, pw, is_admin, role_id in pilot_users:
            existing = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email,)).fetchone()
            if not existing:
                conn.execute(
                    """
                    INSERT INTO users (
                        id, org_id, email, full_name, password_hash,
                        auth_provider, is_active, is_org_admin, mfa_enabled, created_at
                    )
                    VALUES (?, ?, ?, ?, ?, 'local', 1, ?, 0, ?)
                    """,
                    (uid, org_id, email, name, hash_password(pw), int(is_admin), now),
                )
            else:
                uid = existing["id"]

            if role_id:
                for pid in ("proj_cards", "proj_wealth", "proj_mortgage"):
                    # Keep Wealth Advisory restricted for reviewer to demonstrate project isolation if needed,
                    # or give Lead/Analyst/Auditor access to Cards + Wealth.
                    if uid == "usr_reviewer" and pid == "proj_wealth":
                        continue
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO project_memberships (id, user_id, project_id, role_id, created_at)
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (f"pm_{uuid.uuid4().hex[:12]}", uid, pid, role_id, now),
                    )

        # Seed review batches for Cards Support
        conn.execute(
            """
            INSERT OR IGNORE INTO review_batches (
                id, project_id, name, start_date, end_date, reviewer_ids_json, status, created_by, created_at
            )
            VALUES (?, 'proj_cards', 'Batch 1', '2026-11-26', '2026-12-03', ?, 'active', 'usr_lead', ?)
            """,
            ("rb_cards_01", json.dumps(["usr_reviewer", "usr_lead"]), now),
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO review_batches (
                id, project_id, name, start_date, end_date, reviewer_ids_json, status, created_by, created_at
            )
            VALUES (?, 'proj_cards', 'Batch 2 (Fraud Escalations)', '2026-12-04', '2026-12-11', ?, 'planned', 'usr_lead', ?)
            """,
            ("rb_cards_02", json.dumps(["usr_reviewer"]), now),
        )

        # Seed QA Specs & Golden Sets
        conn.execute(
            """
            INSERT OR IGNORE INTO specs (
                id, project_id, name, version, description, criteria_json, golden_call_ids_json, updated_by, updated_at
            )
            VALUES (?, 'proj_cards', 'Cards Dispute & Reg-E Compliance Spec', 'v2.4',
                    'Mandatory disclosures, abusive language handling, and Reg-E provisional credit verification.',
                    ?, ?, 'lead@bankqa.local', ?)
            """,
            (
                "spec_cards_rege",
                json.dumps(
                    [
                        {"id": "crit_1", "title": "Identity Verification Before Account Disclosure", "weight": 25},
                        {"id": "crit_2", "title": "Reg-E 10-Day Provisional Credit Timeline Stated", "weight": 30},
                        {"id": "crit_3", "title": "De-escalation Without Abrupt Disconnect Threat", "weight": 25},
                        {"id": "crit_4", "title": "Accurate APR / Late Fee Waiver Policy", "weight": 20},
                    ]
                ),
                json.dumps(["c_1042", "c_1043"]),
                now,
            ),
        )

        # Seed Connectors
        conn.execute(
            """
            INSERT OR IGNORE INTO connectors (
                id, project_id, name, provider_type, config_json, status, last_sync_at, created_at
            )
            VALUES (?, 'proj_cards', 'Azure Blob — Cards Recording Bucket', 'azure_blob', ?, 'connected', ?, ?)
            """,
            ("conn_cards_azure", json.dumps({"container": "finbank-cards-audio-prod", "region": "eastus2"}), now, now),
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO connectors (
                id, project_id, name, provider_type, config_json, status, last_sync_at, created_at
            )
            VALUES (?, 'proj_cards', 'Genesys Cloud CX Telephony Stream', 'genesys', ?, 'connected', ?, ?)
            """,
            ("conn_cards_genesys", json.dumps({"queue": "Cards_Disputes_Tier2", "mode": "batch_hourly"}), now, now),
        )

        # Seed Calls for Cards Support (with PII inside transcripts to verify redaction!)
        cards_calls = [
            {
                "id": "c_1042",
                "project_id": "proj_cards",
                "batch_id": "BATCH-2026-11-26A",
                "review_batch_id": "rb_cards_01",
                "file_name": "cards_dispute_c1042.wav",
                "duration_sec": 418,
                "channel": "Escalation Line",
                "csa_name": "Rohan Deshmukh (A12)",
                "csa_id": "A12",
                "customer_name": "Vikram Nair",
                "customer_tier": "Enterprise",
                "workflow_stage": "Needs review",
                "priority": "critical",
                "flag_status": "open",
                "assigned_reviewer_name": "Kabir Malhotra",
                "customer_start_score": -60,
                "customer_end_score": 30,
                "abuse_flag": 1,
                "abuse_score": 76,
                "csa_score": 72,
                "satisfaction_index": 64,
                "verdict": "Hostile customer de-escalated, but CSA missed Reg-E provisional credit disclosure.",
                "transcript": [
                    {"timestamp": "00:08", "speaker": "CSA", "text": "Cards Support, Rohan speaking. Can I verify your email or card ending?", "emotion": "neutral"},
                    {"timestamp": "00:19", "speaker": "Customer", "text": "My card 4532 8810 2291 9044 was charged $2,400 twice! Email me at vikram.nair@veltrix.io right now or this is garbage.", "emotion": "angry"},
                    {"timestamp": "00:52", "speaker": "CSA", "text": "I understand how alarming a duplicate $2,400 charge is. Let me place an immediate dispute hold on account acct 99812044.", "emotion": "empathetic"},
                    {"timestamp": "02:14", "speaker": "Customer", "text": "Alright, thank you for moving quickly. Reach me on 415-555-0192 once posted.", "emotion": "relieved"},
                ],
            },
            {
                "id": "c_1043",
                "project_id": "proj_cards",
                "batch_id": "BATCH-2026-11-26A",
                "review_batch_id": None,
                "file_name": "cards_reward_c1043.wav",
                "duration_sec": 245,
                "channel": "Inbound Voice",
                "csa_name": "Meera Iyer (A07)",
                "csa_id": "A07",
                "customer_name": "Sarah Jenkins",
                "customer_tier": "Growth",
                "workflow_stage": "Auto-cleared",
                "priority": "normal",
                "flag_status": "resolved",
                "assigned_reviewer_name": "",
                "customer_start_score": 20,
                "customer_end_score": 50,
                "abuse_flag": 0,
                "abuse_score": 4,
                "csa_score": 94,
                "satisfaction_index": 93,
                "verdict": "Exemplary SOP adherence, clear fee waiver explanation, zero compliance drift.",
                "transcript": [
                    {"timestamp": "00:06", "speaker": "CSA", "text": "Thank you for calling FinBank Cards Support, this is Meera. How can I help?", "emotion": "empathetic"},
                    {"timestamp": "00:18", "speaker": "Customer", "text": "I noticed an annual fee on my Platinum card and wanted to check my eligibility for a waiver.", "emotion": "neutral"},
                    {"timestamp": "01:12", "speaker": "CSA", "text": "I checked your spend threshold and waived the fee immediately. You will see the credit in 2 business days.", "emotion": "calm"},
                ],
            },
            {
                "id": "c_1044",
                "project_id": "proj_cards",
                "batch_id": "BATCH-2026-11-26A",
                "review_batch_id": "rb_cards_01",
                "file_name": "cards_fraud_lock_c1044.wav",
                "duration_sec": 356,
                "channel": "Inbound Voice",
                "csa_name": "Arjun Verma (A19)",
                "csa_id": "A19",
                "customer_name": "Daniel Ortiz",
                "customer_tier": "Enterprise",
                "workflow_stage": "In review",
                "priority": "high",
                "flag_status": "reviewing",
                "assigned_reviewer_name": "Kabir Malhotra",
                "customer_start_score": -45,
                "customer_end_score": -10,
                "abuse_flag": 0,
                "abuse_score": 18,
                "csa_score": 68,
                "satisfaction_index": 58,
                "verdict": "CSA quoted outdated international travel block policy; product accuracy gap flagged.",
                "transcript": [
                    {"timestamp": "00:10", "speaker": "Customer", "text": "My corporate card got declined in Frankfurt even though I submitted travel dates.", "emotion": "frustrated"},
                    {"timestamp": "00:40", "speaker": "CSA", "text": "Travel notices take 48 hours to propagate, so that is expected.", "emotion": "neutral"},
                ],
            },
            {
                "id": "c_1045",
                "project_id": "proj_cards",
                "batch_id": "BATCH-2026-11-26A",
                "review_batch_id": None,
                "file_name": "cards_chargeback_c1045.wav",
                "duration_sec": 292,
                "channel": "Inbound Voice",
                "csa_name": "Priya Nair (A03)",
                "csa_id": "A03",
                "customer_name": "Claire Bennett",
                "customer_tier": "Standard",
                "workflow_stage": "Analyzed",
                "priority": "medium",
                "flag_status": "open",
                "assigned_reviewer_name": "Ananya Sen",
                "customer_start_score": -30,
                "customer_end_score": 40,
                "abuse_flag": 0,
                "abuse_score": 8,
                "csa_score": 86,
                "satisfaction_index": 82,
                "verdict": "Solid dispute intake; awaiting final QA sign-off.",
                "transcript": [
                    {"timestamp": "00:05", "speaker": "CSA", "text": "Hi Claire, I can help file that merchant chargeback right away.", "emotion": "empathetic"},
                ],
            },
            {
                "id": "c_1046",
                "project_id": "proj_cards",
                "batch_id": "BATCH-2026-11-26A",
                "review_batch_id": "rb_cards_01",
                "file_name": "cards_limit_increase_c1046.wav",
                "duration_sec": 210,
                "channel": "Inbound Voice",
                "csa_name": "Meera Iyer (A07)",
                "csa_id": "A07",
                "customer_name": "Hannah Kim",
                "customer_tier": "Growth",
                "workflow_stage": "Done",
                "priority": "normal",
                "flag_status": "resolved",
                "assigned_reviewer_name": "Kabir Malhotra",
                "customer_start_score": 10,
                "customer_end_score": 65,
                "abuse_flag": 0,
                "abuse_score": 0,
                "csa_score": 96,
                "satisfaction_index": 95,
                "verdict": "Verified income disclosure and Reg-B adverse action rules cleanly.",
                "transcript": [
                    {"timestamp": "00:09", "speaker": "CSA", "text": "Your credit line review is complete and approved.", "emotion": "calm"},
                ],
            },
        ]

        # Seed 1 call in Wealth Advisory to demonstrate project isolation!
        wealth_calls = [
            {
                "id": "w_2001",
                "project_id": "proj_wealth",
                "batch_id": "BATCH-WEALTH-01",
                "review_batch_id": None,
                "file_name": "wealth_wire_callback_w2001.wav",
                "duration_sec": 512,
                "channel": "Enterprise Support",
                "csa_name": "Siddharth Rao (W02)",
                "csa_id": "W02",
                "customer_name": "Evelyn Sterling",
                "customer_tier": "Enterprise",
                "workflow_stage": "Needs review",
                "priority": "high",
                "flag_status": "open",
                "assigned_reviewer_name": "Ananya Sen",
                "customer_start_score": -20,
                "customer_end_score": 15,
                "abuse_flag": 0,
                "abuse_score": 12,
                "csa_score": 78,
                "satisfaction_index": 74,
                "verdict": "Wire callback dual-verification completed; minor delay in fee schedule citation.",
                "transcript": [
                    {"timestamp": "00:12", "speaker": "CSA", "text": "Wealth Advisory Desk, Siddharth speaking. Completing dual-control wire callback.", "emotion": "calm"},
                    {"timestamp": "01:05", "speaker": "Customer", "text": "Confirming wire from acct 77421099 to my escrow partner.", "emotion": "neutral"},
                ],
            }
        ]

        for c in [*cards_calls, *wealth_calls]:
            waveform = [round(0.25 + ((i * 17 + len(c["id"])) % 70) / 100.0, 2) for i in range(36)]
            payload = {
                "audioSummary": c["verdict"],
                "transcript": c["transcript"],
                "waveform": waveform,
                "subagents": {
                    "abuse": {
                        "severity": "severe" if c["abuse_score"] >= 70 else "low" if c["abuse_score"] > 10 else "none",
                        "score": c["abuse_score"],
                        "detectedBy": "Customer" if c["abuse_flag"] else "None",
                        "categories": ["Verbal Hostility"] if c["abuse_flag"] else [],
                        "evidenceQuotes": [],
                        "complianceBreach": bool(c["abuse_flag"] and c["csa_score"] < 75),
                        "summary": c["verdict"],
                    },
                    "sentiment": {
                        "overallPolarity": "mixed" if c["customer_start_score"] < 0 < c["customer_end_score"] else "positive" if c["customer_end_score"] > 20 else "negative",
                        "customerStartScore": c["customer_start_score"],
                        "customerEndScore": c["customer_end_score"],
                        "csaComposureScore": c["csa_score"],
                        "trajectory": [
                            {"phase": "Opening", "customerScore": c["customer_start_score"], "csaScore": 80},
                            {"phase": "Closing", "customerScore": c["customer_end_score"], "csaScore": c["csa_score"]},
                        ],
                        "keyTriggers": ["Dispute resolution speed"],
                        "summary": "Customer sentiment tracked from opening to closing.",
                    },
                },
            }
            conn.execute(
                """
                INSERT OR IGNORE INTO calls (
                    id, project_id, batch_id, review_batch_id, file_name, analyzed_at,
                    duration_sec, channel, csa_name, csa_id, customer_name, customer_tier,
                    workflow_stage, priority, flag_status, assigned_reviewer_id,
                    assigned_reviewer_name, customer_start_score, customer_end_score,
                    abuse_flag, abuse_score, csa_score, satisfaction_index, verdict,
                    payload_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    c["id"],
                    c["project_id"],
                    c["batch_id"],
                    c["review_batch_id"],
                    c["file_name"],
                    now,
                    c["duration_sec"],
                    c["channel"],
                    c["csa_name"],
                    c["csa_id"],
                    c["customer_name"],
                    c["customer_tier"],
                    c["workflow_stage"],
                    c["priority"],
                    c["flag_status"],
                    c["assigned_reviewer_name"],
                    c["customer_start_score"],
                    c["customer_end_score"],
                    c["abuse_flag"],
                    c["abuse_score"],
                    c["csa_score"],
                    c["satisfaction_index"],
                    c["verdict"],
                    json.dumps(payload),
                    now,
                ),
            )

        AuditService.record(
            conn,
            org_id=org_id,
            project_id="proj_cards",
            actor_user_id="usr_admin",
            actor_email="admin@bankqa.local",
            action="bootstrap.demo_seeded",
            resource_type="org",
            resource_id=org_id,
            metadata={"projects": 3, "users": len(pilot_users), "calls": len(cards_calls) + len(wealth_calls)},
        )


def main() -> None:
    parser = argparse.ArgumentParser(description="Bootstrap first Admin or pilot demo workspace.")
    parser.add_argument("--email", help="Admin email address")
    parser.add_argument("--password", help="Admin initial password (min 10 chars)")
    parser.add_argument("--name", default="Workspace Admin", help="Admin full name")
    parser.add_argument("--org", default="FinBank", help="Organization name")
    parser.add_argument("--demo", action="store_true", help="Seed full pilot workspace (projects, 5 roles, calls, specs)")
    args = parser.parse_args()

    if args.demo:
        seed_demo_workspace()
        print("Seeded KoralQA pilot workspace (FinBank) with 3 projects and 5 role accounts.")
        return

    if not args.email or not args.password:
        parser.error("Provide --email and --password, or pass --demo.")

    uid = create_first_admin(
        email=args.email,
        password=args.password,
        full_name=args.name,
        org_name=args.org,
        org_slug=args.org.lower().replace(" ", "-"),
    )
    print(f"Created/verified Admin user {args.email} (id={uid})")


if __name__ == "__main__":
    main()
