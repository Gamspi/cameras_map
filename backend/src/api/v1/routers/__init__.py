from api.v1.routers import analyses, auth, cameras, events, health, videos
from core.config import settings

routes = (
    {
        "router": health.router,
        "prefix": settings.API_V1_PREFIX,
    },
    {
        "router": auth.router,
        "prefix": settings.API_V1_PREFIX,
    },
    {
        "router": cameras.router,
        "prefix": settings.API_V1_PREFIX,
    },
    {
        "router": videos.router,
        "prefix": settings.API_V1_PREFIX,
    },
    {
        "router": events.router,
        "prefix": settings.API_V1_PREFIX,
    },
    {
        "router": analyses.router,
        "prefix": settings.API_V1_PREFIX,
    },
)
