"""Guardian FastAPI application factory."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from guardian_api.db import create_engine_for, init_db
from guardian_api.settings import Enforcement, Mode, Settings, get_settings


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str = "guardian-api"
    mode: Mode
    enforcement: Enforcement
    simulated: bool = Field(
        default=True,
        description="True unless this process is connected to real-money trading.",
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    resolved = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        engine = create_engine_for(resolved)
        init_db(engine)
        app.state.engine = engine
        yield
        engine.dispose()

    application = FastAPI(
        title="Guardian API",
        version="0.1.0",
        description="Portfolio-level risk desk for retail algo traders.",
        lifespan=lifespan,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=resolved.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    def health() -> HealthResponse:
        return HealthResponse(mode=resolved.mode, enforcement=resolved.enforcement)

    application.add_api_route(
        "/healthz",
        health,
        methods=["GET"],
        response_model=HealthResponse,
        tags=["system"],
        summary="Liveness probe",
    )
    application.add_api_route(
        "/health",
        health,
        methods=["GET"],
        response_model=HealthResponse,
        tags=["system"],
        summary="Liveness probe (alias of /healthz)",
    )
    return application


app = create_app()
