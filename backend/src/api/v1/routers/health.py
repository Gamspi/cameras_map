import asyncio

from fastapi import APIRouter, Response, status

from api.dependencies import DbSessionDep
from api.v1.health_probes import probe_minio, probe_postgres, probe_redis
from api.v1.schemas.health import HealthCheck

router = APIRouter(prefix="/health", tags=["Health"])


@router.get(
    "",
    response_model=HealthCheck,
    response_model_exclude_none=True,
    summary="Health Check",
    description=(
        "Checks PostgreSQL, Redis (cache + Celery broker/backend), and MinIO. "
        "Returns HTTP 200 when all dependencies are healthy, or 503 when degraded."
    ),
)
async def health_check(response: Response, db: DbSessionDep) -> HealthCheck:
    postgresql, redis, minio = await asyncio.gather(
        probe_postgres(db),
        probe_redis(),
        probe_minio(),
    )
    checks = {
        "postgresql": postgresql,
        "redis": redis,
        "minio": minio,
    }
    healthy = all(item.status == "up" for item in checks.values())
    if not healthy:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return HealthCheck(
        status="healthy" if healthy else "unhealthy",
        checks=checks,
    )
