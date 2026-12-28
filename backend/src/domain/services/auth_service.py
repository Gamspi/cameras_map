import uuid

from api.v1.schemas.auth import MeResponse, TokenPairResponse, UserResponse
from core.cache.cache import RedisCache
from core.cache.cache_keys import jwt_revoked_key
from core.config import settings
from core.exceptions import ConflictException
from core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    remaining_ttl_seconds,
    verify_password,
)
from data.models.user import User
from data.repositories.user_repository import UserRepository
from domain.exceptions.auth_exceptions import (
    EmailAlreadyRegisteredException,
    InvalidCredentialsException,
    InvalidTokenException,
    TokenRevokedException,
)
from domain.mappers.user_mapper import UserMapper
from utils.formatting import normalize_email


class AuthService:
    def __init__(self, user_repository: UserRepository, cache: RedisCache):
        self.user_repository = user_repository
        self.cache = cache

    @staticmethod
    def _issue_token_pair(user_id: uuid.UUID) -> TokenPairResponse:
        access_token, _ = create_access_token(user_id)
        refresh_token, _ = create_refresh_token(user_id)
        return UserMapper.to_token_pair(
            access_token=access_token,
            refresh_token=refresh_token,
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        )

    async def register(
        self,
        email: str,
        full_name: str,
        password: str,
        organization: str | None = None,
    ) -> UserResponse:
        normalized_email = normalize_email(email)
        existing = await self.user_repository.get_by_email(normalized_email)
        if existing is not None:
            raise EmailAlreadyRegisteredException()

        user = await self.user_repository.create(
            email=normalized_email,
            full_name=full_name.strip(),
            organization=organization.strip() if organization else None,
            password_hash=hash_password(password),
        )
        try:
            await self.user_repository.commit()
        except ConflictException as exc:
            raise EmailAlreadyRegisteredException() from exc

        await self.user_repository.session.refresh(user)
        return UserMapper.to_user_response(user)

    async def login(self, email: str, password: str) -> TokenPairResponse:
        normalized_email = normalize_email(email)
        user = await self.user_repository.get_by_email(normalized_email)
        if user is None or not verify_password(password, user.password_hash):
            raise InvalidCredentialsException()

        return self._issue_token_pair(user.id)

    async def refresh(self, refresh_token: str) -> TokenPairResponse:
        claims = decode_token(refresh_token, expected_type="refresh")
        user_id = uuid.UUID(claims["sub"])
        jti: str = claims["jti"]
        ttl = remaining_ttl_seconds(claims)

        # Atomic single-use rotation via Redis SET NX EX.
        # Note: RedisCache.set_nx_ex also returns False on RedisError, which
        # fails closed (rejects refresh when revocation store is unavailable).
        acquired = await self.cache.set_nx_ex(jwt_revoked_key(jti), "1", max(ttl, 1))
        if not acquired:
            raise TokenRevokedException()

        user = await self.user_repository.get_by_id(user_id)
        if user is None:
            raise InvalidTokenException()

        return self._issue_token_pair(user.id)

    async def logout(
        self,
        refresh_token: str,
        current_user_id: uuid.UUID | None = None,
    ) -> None:
        claims = decode_token(refresh_token, expected_type="refresh")
        if current_user_id is not None and claims.get("sub") != str(current_user_id):
            raise InvalidTokenException("Refresh-токен не принадлежит текущему пользователю")
        jti: str = claims["jti"]
        ttl = remaining_ttl_seconds(claims)
        if ttl > 0:
            await self.cache.set_raw(jwt_revoked_key(jti), "1", ttl)

    async def get_user_from_access_token(self, access_token: str) -> User:
        claims = decode_token(access_token, expected_type="access")
        user_id = uuid.UUID(claims["sub"])
        user = await self.user_repository.get_by_id(user_id)
        if user is None:
            raise InvalidTokenException()
        return user

    async def get_me(self, user: User) -> MeResponse:
        recent_videos = await self.user_repository.get_recent_videos_by_author(
            author_id=user.id,
            limit=10,
        )
        return UserMapper.to_me_response(user, recent_videos)
