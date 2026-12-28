from api.v1.routers import auth, health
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
)
