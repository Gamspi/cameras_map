from api.v1.routers import health
from core.config import settings

routes = (
    {
        "router": health.router,
        "prefix": settings.API_V1_PREFIX,
    },
)
