import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.v1.routers import routes
from core.cache.cache import get_cache
from core.config import settings
from core.database import async_session_maker, dispose_engine
from core.exceptions import register_exception_handlers
from core.logging_config import setup_logging
from data.repositories.camera_repository import CameraRepository
from domain.services.geojson_cache_service import GeoJSONCacheService

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage FastAPI startup and shutdown resources."""
    setup_logging()
    try:
        async with async_session_maker() as session:
            cache_service = GeoJSONCacheService(
                camera_repository=CameraRepository(session),
                cache=get_cache(),
            )
            await cache_service.warmup()
    except Exception as exc:
        logger.warning("GeoJSON cache warmup skipped on startup: %s", exc)
    logger.info("Application started")

    yield

    await get_cache().close()
    await dispose_engine()
    logger.info("Application stopped")


app = FastAPI(
    title=settings.APP_NAME,
    description="REST API сервиса видеоаналитики и карты камер",
    version=settings.VERSION,
    docs_url=settings.DOCS_URL,
    redoc_url=settings.REDOC_URL,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

for route in routes:
    app.include_router(
        route["router"],
        prefix=route["prefix"],
    )


@app.get("/")
def root() -> dict[str, str]:
    """Root endpoint."""
    return {
        "message": f"Welcome to {settings.APP_NAME}",
        "docs": settings.DOCS_URL,
        "version": settings.VERSION,
    }
