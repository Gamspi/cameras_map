"""FastAPI dependency providers and Annotated aliases."""

from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from core.cache.cache import RedisCache, get_cache
from core.database import get_db
from core.exceptions import UnauthorizedException
from data.models.user import User
from data.repositories.camera_repository import CameraRepository
from data.repositories.user_repository import UserRepository
from domain.services.auth_service import AuthService
from domain.services.camera_service import CameraService
from domain.services.geojson_cache_service import GeoJSONCacheService

bearer_scheme = HTTPBearer(auto_error=False)

DbSessionDep = Annotated[AsyncSession, Depends(get_db)]


def get_redis_cache() -> RedisCache:
    return get_cache()


CacheDep = Annotated[RedisCache, Depends(get_redis_cache)]


def get_user_repository(db: DbSessionDep) -> UserRepository:
    return UserRepository(db)


UserRepositoryDep = Annotated[UserRepository, Depends(get_user_repository)]


def get_auth_service(
    user_repository: UserRepositoryDep,
    cache: CacheDep,
) -> AuthService:
    return AuthService(user_repository=user_repository, cache=cache)


AuthServiceDep = Annotated[AuthService, Depends(get_auth_service)]


def get_camera_repository(db: DbSessionDep) -> CameraRepository:
    return CameraRepository(db)


CameraRepositoryDep = Annotated[CameraRepository, Depends(get_camera_repository)]


def get_geojson_cache_service(
    camera_repository: CameraRepositoryDep,
    cache: CacheDep,
) -> GeoJSONCacheService:
    return GeoJSONCacheService(camera_repository=camera_repository, cache=cache)


GeoJSONCacheServiceDep = Annotated[
    GeoJSONCacheService,
    Depends(get_geojson_cache_service),
]


def get_camera_service(
    camera_repository: CameraRepositoryDep,
    geojson_cache: GeoJSONCacheServiceDep,
) -> CameraService:
    return CameraService(
        camera_repository=camera_repository,
        geojson_cache=geojson_cache,
    )


CameraServiceDep = Annotated[CameraService, Depends(get_camera_service)]


async def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    auth_service: AuthServiceDep,
) -> User:
    if (
        credentials is None
        or credentials.scheme.lower() != "bearer"
        or not credentials.credentials
    ):
        raise UnauthorizedException("Требуется авторизация", code="UNAUTHORIZED")
    return await auth_service.get_user_from_access_token(credentials.credentials)


CurrentUserDep = Annotated[User, Depends(get_current_user)]
