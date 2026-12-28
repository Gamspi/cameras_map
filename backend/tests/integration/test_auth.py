import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete

from core.cache.cache import get_cache
from core.cache.cache_keys import jwt_revoked_key
from core.database import async_session_maker
from core.security import decode_token
from data.models.user import User
from main import app

pytestmark = pytest.mark.integration


def _unique_email(prefix: str = "auth-test") -> str:
    return f"{prefix}-{uuid.uuid4().hex}@example.com"


async def _cleanup(emails: list[str], refresh_tokens: list[str]) -> None:
    if emails:
        async with async_session_maker() as session:
            await session.execute(delete(User).where(User.email.in_(emails)))
            await session.commit()

    cache = get_cache()
    revoked_keys: list[str] = []
    for token in refresh_tokens:
        try:
            claims = decode_token(token, expected_type="refresh")
            revoked_keys.append(jwt_revoked_key(claims["jti"]))
        except Exception:
            continue
    if revoked_keys:
        await cache.delete_many(*revoked_keys)


async def test_register_short_password_returns_422() -> None:
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        resp = await client.post(
            "/api/v1/auth/register",
            json={
                "email": _unique_email("short-pw"),
                "full_name": "Тестов Тест Тестович",
                "password": "short",
            },
        )
        assert resp.status_code == 422, resp.text


async def test_auth_full_lifecycle() -> None:
    email = _unique_email("lifecycle")
    password = "StrongPassword123!"
    emails = [email]
    refresh_tokens: list[str] = []

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            # 1. Register
            reg = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": f"  {email.upper()}  ",
                    "full_name": "Михайлов Иван Иванович",
                    "password": password,
                    "organization": "  ЦОДД  ",
                },
            )
            assert reg.status_code == 201, reg.text
            reg_data = reg.json()
            assert reg_data["email"] == email
            assert reg_data["short_name"] == "Михайлов И. И."
            assert reg_data["organization"] == "ЦОДД"
            assert "password_hash" not in reg_data

            # 2. Duplicate register -> 409
            dup = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": email,
                    "full_name": "Другой Человек",
                    "password": password,
                },
            )
            assert dup.status_code == 409
            assert dup.json()["code"] == "EMAIL_ALREADY_EXISTS"

            # 3. Login invalid password -> 401
            bad_login = await client.post(
                "/api/v1/auth/login",
                json={"email": email, "password": "wrong-password"},
            )
            assert bad_login.status_code == 401
            assert bad_login.json()["code"] == "INVALID_CREDENTIALS"

            # 4. Login valid -> 200
            login_resp = await client.post(
                "/api/v1/auth/login",
                json={"email": email, "password": password},
            )
            assert login_resp.status_code == 200, login_resp.text
            pair1 = login_resp.json()
            assert pair1["token_type"] == "bearer"
            assert pair1["expires_in"] > 0
            refresh_tokens.append(pair1["refresh_token"])

            # 5. GET /me without auth -> 401
            unauth_me = await client.get("/api/v1/me")
            assert unauth_me.status_code == 401

            # 6. GET /me with refresh token instead of access -> 401
            wrong_type_me = await client.get(
                "/api/v1/me",
                headers={"Authorization": f"Bearer {pair1['refresh_token']}"},
            )
            assert wrong_type_me.status_code == 401

            # 7. GET /me with access token -> 200
            me_resp = await client.get(
                "/api/v1/me",
                headers={"Authorization": f"Bearer {pair1['access_token']}"},
            )
            assert me_resp.status_code == 200, me_resp.text
            me_data = me_resp.json()
            assert me_data["email"] == email
            assert me_data["short_name"] == "Михайлов И. И."
            assert me_data["recent_videos"] == []

            # 8. Refresh without access token -> 200 and rotates pair
            refresh_resp = await client.post(
                "/api/v1/auth/refresh",
                json={"refresh_token": pair1["refresh_token"]},
            )
            assert refresh_resp.status_code == 200, refresh_resp.text
            pair2 = refresh_resp.json()
            assert pair2["refresh_token"] != pair1["refresh_token"]
            refresh_tokens.append(pair2["refresh_token"])

            # 9. Reusing old refresh token -> 401 TOKEN_REVOKED
            reuse_resp = await client.post(
                "/api/v1/auth/refresh",
                json={"refresh_token": pair1["refresh_token"]},
            )
            assert reuse_resp.status_code == 401
            assert reuse_resp.json()["code"] == "TOKEN_REVOKED"

            # 10. Logout -> 204
            logout_resp = await client.post(
                "/api/v1/auth/logout",
                headers={"Authorization": f"Bearer {pair2['access_token']}"},
                json={"refresh_token": pair2["refresh_token"]},
            )
            assert logout_resp.status_code == 204

            # 11. Refresh after logout -> 401 TOKEN_REVOKED
            after_logout = await client.post(
                "/api/v1/auth/refresh",
                json={"refresh_token": pair2["refresh_token"]},
            )
            assert after_logout.status_code == 401
            assert after_logout.json()["code"] == "TOKEN_REVOKED"
    finally:
        await _cleanup(emails, refresh_tokens)
