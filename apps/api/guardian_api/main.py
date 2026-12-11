"""Guardian FastAPI application factory."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress
from typing import Literal

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

from guardian_api.catalog import Catalog
from guardian_api.db import create_engine_for, init_db
from guardian_api.desk import Desk, DeskError
from guardian_api.routes import router
from guardian_api.settings import Enforcement, Mode, Settings, get_settings
from guardian_api.store import Store


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str = "guardian-api"
    replay_loaded: bool = False
    warm: bool = False
    enforcement_mode: Enforcement = "suggest"
    kill_switch: bool = False
    mode: Mode
    enforcement: Enforcement
    simulated: bool = Field(
        default=True,
        description="True unless this process is connected to real-money trading.",
    )


def create_app(settings: Settings | None = None, *, catalog: Catalog | None = None) -> FastAPI:
    resolved = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        engine = create_engine_for(resolved)
        init_db(engine)
        app.state.engine = engine
        store = Store(resolved.db_path)
        source = catalog or Catalog(artifact_path=resolved.replay_artifact_path)
        desk = Desk(store, source, resolved)
        if catalog is None:
            desk.catalog.prepare(resolved.db_path.parent / "replay-cache")
        app.state.desk = desk
        app.include_router(router(desk))

        def warm_contexts() -> None:
            with desk.lock:
                desk.catalog.replay.finish()

        async def clock() -> None:
            while True:
                await asyncio.sleep(1 / desk.state["speed"])
                if (
                    catalog is None
                    and len(desk.catalog.replay.ticks) < desk.catalog.replay.clock.length
                ):
                    await asyncio.to_thread(warm_contexts)
                await asyncio.to_thread(desk.advance)

        task = asyncio.create_task(clock())
        try:
            yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
            # A cancelled to_thread call may still be completing an atomic tick.
            with desk.lock:
                store.close()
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

    @application.exception_handler(DeskError)
    async def desk_error(request: Request, exc: DeskError) -> JSONResponse:
        if hasattr(request.app.state, "desk") and request.url.path not in (
            "/prices",
            "/strategies",
            "/gate/decisions",
            "/paper-orders",
            "/preflight",
        ):
            await asyncio.to_thread(request.app.state.desk.error, exc.code)
        return JSONResponse(
            status_code=exc.status,
            content={"simulated": True, "code": exc.code, "message": exc.code},
        )

    @application.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
        if hasattr(request.app.state, "desk") and request.url.path not in (
            "/prices",
            "/strategies",
            "/gate/decisions",
            "/paper-orders",
            "/preflight",
        ):
            await asyncio.to_thread(request.app.state.desk.error, f"http_{exc.status_code}")
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "simulated": True,
                "code": f"http_{exc.status_code}",
                "message": "Request not supported",
            },
        )

    @application.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        if hasattr(request.app.state, "desk") and request.url.path not in (
            "/prices",
            "/strategies",
            "/gate/decisions",
            "/paper-orders",
            "/preflight",
        ):
            await asyncio.to_thread(request.app.state.desk.error, "validation_error")
        return JSONResponse(
            status_code=422,
            content={
                "simulated": True,
                "code": "validation_error",
                "message": "Invalid request fields",
            },
        )

    def health() -> HealthResponse:
        desk = getattr(application.state, "desk", None)
        return HealthResponse(
            mode=resolved.mode,
            enforcement=resolved.enforcement,
            replay_loaded=desk is not None,
            warm=(
                desk is not None
                and len(desk.catalog.replay.ticks) == desk.catalog.replay.clock.length
            ),
            enforcement_mode=desk.settings["enforcement_mode"] if desk else resolved.enforcement,
            kill_switch=desk.settings["kill_switch"] if desk else False,
        )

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
