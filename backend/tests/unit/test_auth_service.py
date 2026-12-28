import uuid
from datetime import UTC, datetime, timedelta

import jwt
import pytest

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
from domain.exceptions.auth_exceptions import (
    EmailAlreadyRegisteredException,
    InvalidCredentialsException,
    InvalidTokenException,
    TokenRevokedException,
)
from domain.services.auth_service import AuthService
from utils.formatting import format_short_name, normalize_email


class FakeSession:
    async def refresh(self, obj: object) -> None:
        return None


class FakeUserRepository:
    def __init__(self) -> None:
        self.session = FakeSession()
        self._users: dict[uuid.UUID, User] = {}
        self._by_email: dict[str, User] = {}
        self.raise_conflict_on_commit = False

    async def get_by_email(self, email: str) -> User | None:
        return self._by_email.get(email)

    async def get_by_id(self, model_id: uuid.UUID) -> User | None:
        return self._users.get(model_id)

    async def create(self, **kwargs) -> User:
        user = User(
            id=uuid.uuid4(),
            created_at=datetime.now(UTC),
            **kwargs,
        )
        self._users[user.id] = user
        self._by_email[user.email] = user
        return user

    async def commit(self) -> None:
        if self.raise_conflict_on_commit:
            raise ConflictException()

    async def get_recent_videos_by_author(self, author_id: uuid.UUID, limit: int = 10):
        return []


class FakeRedisCache:
    def __init__(self) -> None:
        self._store: dict[str, str] = {}
        self.force_set_nx_false = False

    async def set_nx_ex(self, key: str, value: str, ttl: int) -> bool:
        if self.force_set_nx_false:
            return False
        if key in self._store:
            return False
        self._store[key] = value
        return True

    async def set_raw(self, key: str, value: str, ttl: int | None = None) -> None:
        self._store[key] = value

    async def exists(self, key: str) -> bool:
        return key in self._store


@pytest.mark.parametrize(
    ("full_name", "expected"),
    [
        ("Михайлов Иван Иванович", "Михайлов И. И."),
        ("Иванов Пётр", "Иванов П."),
        ("Оператор", "Оператор"),
        ("  Петров   Сергей   Алексеевич  ", "Петров С. А."),
        ("", ""),
    ],
)
def test_format_short_name(full_name: str, expected: str) -> None:
    assert format_short_name(full_name) == expected


def test_normalize_email() -> None:
    assert normalize_email("  User.Test@Example.COM ") == "user.test@example.com"


def test_password_hashing_argon2id() -> None:
    raw = "StrongPass123!"
    hashed = hash_password(raw)
    assert hashed.startswith("$argon2id$")
    assert hashed != raw
    assert verify_password(raw, hashed) is True
    assert verify_password("WrongPass123!", hashed) is False
    assert verify_password(raw, "not-a-valid-hash") is False


def test_jwt_create_and_decode_valid_tokens() -> None:
    user_id = uuid.uuid4()

    access_token, access_claims = create_access_token(user_id)
    decoded_access = decode_token(access_token, expected_type="access")
    assert decoded_access["sub"] == str(user_id)
    assert decoded_access["type"] == "access"
    assert decoded_access["jti"] == access_claims["jti"]
    assert remaining_ttl_seconds(decoded_access) > 0

    refresh_token, refresh_claims = create_refresh_token(user_id)
    decoded_refresh = decode_token(refresh_token, expected_type="refresh")
    assert decoded_refresh["sub"] == str(user_id)
    assert decoded_refresh["type"] == "refresh"
    assert decoded_refresh["jti"] == refresh_claims["jti"]
    assert remaining_ttl_seconds(decoded_refresh) > 0


def test_jwt_decode_rejects_wrong_type() -> None:
    user_id = uuid.uuid4()
    access_token, _ = create_access_token(user_id)
    refresh_token, _ = create_refresh_token(user_id)

    with pytest.raises(InvalidTokenException):
        decode_token(access_token, expected_type="refresh")

    with pytest.raises(InvalidTokenException):
        decode_token(refresh_token, expected_type="access")


def test_jwt_decode_rejects_expired_token() -> None:
    now = datetime.now(UTC)
    claims = {
        "sub": str(uuid.uuid4()),
        "type": "access",
        "iat": int((now - timedelta(minutes=10)).timestamp()),
        "exp": int((now - timedelta(seconds=1)).timestamp()),
        "jti": str(uuid.uuid4()),
    }
    expired_token = jwt.encode(
        claims,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    assert remaining_ttl_seconds(claims) == 0
    with pytest.raises(InvalidTokenException):
        decode_token(expired_token, expected_type="access")


def test_jwt_decode_rejects_tampered_token() -> None:
    token, _ = create_access_token(uuid.uuid4())
    parts = token.split(".")
    tampered_sig = parts[2][:-1] + ("A" if parts[2][-1] != "A" else "B")
    tampered = f"{parts[0]}.{parts[1]}.{tampered_sig}"

    with pytest.raises(InvalidTokenException):
        decode_token(tampered, expected_type="access")


async def test_auth_service_register_success_and_duplicate() -> None:
    repo = FakeUserRepository()
    cache = FakeRedisCache()
    service = AuthService(repo, cache)  # type: ignore[arg-type]

    created = await service.register(
        email="  Operator@Example.COM ",
        full_name="Михайлов Иван Иванович",
        password="Password123!",
        organization="ЦОДД",
    )
    assert created.email == "operator@example.com"
    assert created.short_name == "Михайлов И. И."
    assert created.organization == "ЦОДД"

    with pytest.raises(EmailAlreadyRegisteredException) as exc_info:
        await service.register(
            email="operator@example.com",
            full_name="Другой Пользователь",
            password="Password123!",
        )
    assert exc_info.value.status_code == 409
    assert exc_info.value.code == "EMAIL_ALREADY_EXISTS"


async def test_auth_service_login_success_and_failures() -> None:
    repo = FakeUserRepository()
    cache = FakeRedisCache()
    service = AuthService(repo, cache)  # type: ignore[arg-type]

    await service.register(
        email="user@example.com",
        full_name="Иванов Пётр",
        password="SecretPassword1",
    )

    pair = await service.login("USER@example.com", "SecretPassword1")
    assert pair.token_type == "bearer"
    assert pair.expires_in == settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    assert decode_token(pair.access_token, expected_type="access")["type"] == "access"
    assert decode_token(pair.refresh_token, expected_type="refresh")["type"] == "refresh"

    with pytest.raises(InvalidCredentialsException) as wrong_pw:
        await service.login("user@example.com", "WrongPassword")
    assert wrong_pw.value.status_code == 401

    with pytest.raises(InvalidCredentialsException) as unknown_user:
        await service.login("nobody@example.com", "SecretPassword1")
    assert unknown_user.value.status_code == 401


async def test_auth_service_refresh_rotates_and_rejects_reuse() -> None:
    repo = FakeUserRepository()
    cache = FakeRedisCache()
    service = AuthService(repo, cache)  # type: ignore[arg-type]

    await service.register(
        email="rotate@example.com",
        full_name="Сидоров Алексей",
        password="SecretPassword1",
    )
    pair1 = await service.login("rotate@example.com", "SecretPassword1")
    pair2 = await service.refresh(pair1.refresh_token)

    assert pair2.refresh_token != pair1.refresh_token
    assert pair2.access_token != pair1.access_token

    with pytest.raises(TokenRevokedException) as exc_info:
        await service.refresh(pair1.refresh_token)
    assert exc_info.value.status_code == 401
    assert exc_info.value.code == "TOKEN_REVOKED"


async def test_auth_service_logout_revokes_refresh() -> None:
    repo = FakeUserRepository()
    cache = FakeRedisCache()
    service = AuthService(repo, cache)  # type: ignore[arg-type]

    await service.register(
        email="logout@example.com",
        full_name="Кузнецова Мария",
        password="SecretPassword1",
    )
    pair = await service.login("logout@example.com", "SecretPassword1")

    await service.logout(pair.refresh_token)

    with pytest.raises(TokenRevokedException) as exc_info:
        await service.refresh(pair.refresh_token)
    assert exc_info.value.status_code == 401
    assert exc_info.value.code == "TOKEN_REVOKED"
