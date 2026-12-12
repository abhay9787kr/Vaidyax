import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.endpoints.health import get_health, get_readiness
from app.api.v1.router import api_router
from app.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.middleware.request_logging import RequestLoggingMiddleware
from app.modules.intelligent_care.model_registry import model_registry
from app.modules.realtime.router import router as realtime_router
from app.modules.sos.router import ws_router as sos_ws_router
from app.schemas.health import HealthResponse

settings = get_settings()
configure_logging(debug=settings.debug)
logger = logging.getLogger("vaidyax.main")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.validate_production_settings()
    model_registry.load()
    logger.info("Starting %s (%s)", settings.app_name, settings.app_env)
    yield
    logger.info("Shutting down %s", settings.app_name)


def create_application() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    application = FastAPI(
        title=f"{settings.app_name} API",
        version="0.1.0",
        description="VaidyaX — The Health Bridge healthcare coordination platform API.",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    application.add_middleware(RequestLoggingMiddleware)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)

    @application.get("/health", response_model=HealthResponse, tags=["Health"])
    def root_health() -> HealthResponse:
        return get_health()

    @application.get("/ready", response_model=HealthResponse, tags=["Health"])
    def root_readiness(response: Response) -> HealthResponse:
        return get_readiness(response)

    application.include_router(api_router, prefix=settings.api_v1_prefix)
    application.include_router(realtime_router)
    application.include_router(sos_ws_router)

    return application


app = create_application()
