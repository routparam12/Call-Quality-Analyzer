"""KoralQA FastAPI entrypoint mounting auth, identity, audit, and project-scoped routers."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.audit.router import router as audit_router
from app.auth.router import router as auth_router
from app.core.config import get_settings
from app.core.db import db_session, init_db
from app.identity.router import router as identity_router
from app.projects.router import router as projects_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    if os.getenv("KORALQA_AUTO_SEED_DEMO", "1") == "1":
        with db_session() as conn:
            count = conn.execute("SELECT COUNT(*) AS cnt FROM users").fetchone()["cnt"]
        if count == 0:
            from scripts.seed_admin import seed_demo_workspace

            seed_demo_workspace()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    application = FastAPI(
        title=settings.app_name,
        version="2.0.0",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.public_app_url, "http://localhost:3000", "http://127.0.0.1:3000"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.get("/api/health")
    async def health() -> dict[str, str]:
        return {"status": "ok", "auth_provider": settings.auth_provider}

    application.include_router(auth_router, prefix="/api")
    application.include_router(identity_router, prefix="/api")
    application.include_router(audit_router, prefix="/api")
    application.include_router(projects_router, prefix="/api")

    return application


app = create_app()
