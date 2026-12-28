import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

import jwt
from pwdlib import PasswordHash

from core.config import settings
from domain.exceptions.auth_exceptions import InvalidTokenException

_password_hash = PasswordHash.recommended()


def hash_password(password: str) -> str:
    """Hash a plain-text password using Argon2id."""
    return _password_hash.hash(password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plain-text password against an Argon2id hash."""
    try:
        return _password_hash.verify(plain_password, password_hash)
    except Exception:
        return False


def _create_token(
    user_id: uuid.UUID,
    token_type: Literal["access", "refresh"],
    expires_delta: timedelta,
) -> tuple[str, dict[str, Any]]:
    now = datetime.now(UTC)
    exp = now + expires_delta
    claims: dict[str, Any] = {
        "sub": str(user_id),
        "type": token_type,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "jti": str(uuid.uuid4()),
    }
    encoded = jwt.encode(
        claims,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    return encoded, claims


def create_access_token(user_id: uuid.UUID) -> tuple[str, dict[str, Any]]:
    """Create a signed JWT access token and return (token, claims)."""
    return _create_token(
        user_id=user_id,
        token_type="access",
        expires_delta=timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
    )


def create_refresh_token(user_id: uuid.UUID) -> tuple[str, dict[str, Any]]:
    """Create a signed JWT refresh token and return (token, claims)."""
    return _create_token(
        user_id=user_id,
        token_type="refresh",
        expires_delta=timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )


def decode_token(
    token: str,
    expected_type: Literal["access", "refresh"],
) -> dict[str, Any]:
    """Decode and validate a JWT token, enforcing required claims and token type."""
    try:
        claims = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["sub", "type", "iat", "exp", "jti"]},
        )
    except jwt.PyJWTError as exc:
        raise InvalidTokenException() from exc

    if claims.get("type") != expected_type:
        raise InvalidTokenException()

    sub = claims.get("sub")
    jti = claims.get("jti")
    exp = claims.get("exp")

    if not isinstance(sub, str) or not sub:
        raise InvalidTokenException()
    try:
        uuid.UUID(sub)
    except ValueError as exc:
        raise InvalidTokenException() from exc

    if not isinstance(jti, str) or not jti:
        raise InvalidTokenException()

    if isinstance(exp, bool) or not isinstance(exp, (int, float)):
        raise InvalidTokenException()

    return claims


def remaining_ttl_seconds(claims: dict[str, Any]) -> int:
    """Return remaining lifetime of token claims in whole seconds (min 1 if unexpired, 0 if expired)."""
    exp = claims.get("exp")
    if isinstance(exp, bool) or not isinstance(exp, (int, float)):
        return 0
    remaining = exp - datetime.now(UTC).timestamp()
    if remaining <= 0:
        return 0
    return max(1, int(remaining))
