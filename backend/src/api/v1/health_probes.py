import asyncio
import logging

import urllib3
from minio import Minio
from redis.asyncio import from_url
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from api.v1.schemas.health import DependencyCheck
from core.config import get_celery_settings, get_minio_settings, settings
from storage.minio_service import _normalize_endpoint

logger = logging.getLogger(__name__)

PROBE_TIMEOUT_SECONDS = 2.0


def _down(exc: BaseException) -> DependencyCheck:
    return DependencyCheck(status="down", detail=type(exc).__name__)


def _up() -> DependencyCheck:
    return DependencyCheck(status="up")


async def probe_postgres(session: AsyncSession) -> DependencyCheck:
    """Execute SELECT 1 against PostgreSQL."""
    try:
        await asyncio.wait_for(
            session.execute(text("SELECT 1")),
            timeout=PROBE_TIMEOUT_SECONDS,
        )
        return _up()
    except Exception as exc:
        logger.warning("health postgresql: %s", type(exc).__name__)
        return _down(exc)


async def _ping_redis(url: str) -> None:
    client = from_url(
        url,
        socket_connect_timeout=PROBE_TIMEOUT_SECONDS,
        socket_timeout=PROBE_TIMEOUT_SECONDS,
    )
    try:
        await asyncio.wait_for(client.ping(), timeout=PROBE_TIMEOUT_SECONDS)
    finally:
        await client.aclose()


async def probe_redis() -> DependencyCheck:
    """Ping Redis cache URL plus Celery broker/backend URLs when they use Redis."""
    celery_cfg = get_celery_settings()
    targets: list[tuple[str, str]] = [("cache", settings.REDIS_URL)]
    seen = {settings.REDIS_URL}

    for label, url in (
        ("broker", celery_cfg.CELERY_BROKER_URL),
        ("result_backend", celery_cfg.CELERY_RESULT_BACKEND),
    ):
        if url.startswith(("redis://", "rediss://")) and url not in seen:
            targets.append((label, url))
            seen.add(url)

    for label, url in targets:
        try:
            await _ping_redis(url)
        except Exception as exc:
            logger.warning("health redis %s: %s", label, type(exc).__name__)
            return DependencyCheck(
                status="down",
                detail=f"{label}:{type(exc).__name__}",
            )
    return _up()


def _minio_list_buckets() -> None:
    cfg = get_minio_settings()
    http = urllib3.PoolManager(
        timeout=urllib3.Timeout(
            connect=PROBE_TIMEOUT_SECONDS,
            read=PROBE_TIMEOUT_SECONDS,
        ),
        retries=False,
    )
    endpoint, secure = _normalize_endpoint(cfg.MINIO_ENDPOINT, cfg.MINIO_SECURE)
    client = Minio(
        endpoint=endpoint,
        access_key=cfg.MINIO_ACCESS_KEY,
        secret_key=cfg.MINIO_SECRET_KEY,
        secure=secure,
        region="us-east-1",
        http_client=http,
    )
    client.list_buckets()


async def probe_minio() -> DependencyCheck:
    """Check MinIO reachability and credentials via list_buckets."""
    try:
        await asyncio.wait_for(
            asyncio.to_thread(_minio_list_buckets),
            timeout=PROBE_TIMEOUT_SECONDS + 1,
        )
        return _up()
    except Exception as exc:
        logger.warning("health minio: %s", type(exc).__name__)
        return _down(exc)
