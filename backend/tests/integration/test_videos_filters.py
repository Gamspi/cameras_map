import uuid
from datetime import datetime, timezone

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, select

from core.cache.cache import get_cache
from core.cache.cache_keys import jwt_revoked_key
from core.database import async_session_maker
from core.security import decode_token
from data.models.analysis import Analysis, AnalysisStatus, AnalysisType
from data.models.camera import Camera
from data.models.user import User
from data.models.video import TimeOfDay, TracingStatus, Video
from data.repositories.camera_repository import CameraRepository
from domain.services.geojson_cache_service import GeoJSONCacheService
from main import app

pytestmark = pytest.mark.integration


async def _register_and_login(
    client: AsyncClient,
    full_name: str,
    tag: str,
    label: str,
) -> tuple[str, str, str, str]:
    email = f"vid-{label}-{tag}@example.com"
    password = "StrongPassword123!"
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": full_name,
            "password": password,
        },
    )
    assert reg.status_code == 201, reg.text
    user_id = reg.json()["id"]

    login = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login.status_code == 200, login.text
    tokens = login.json()
    return user_id, email, tokens["access_token"], tokens["refresh_token"]


async def _force_warmup_cache() -> None:
    async with async_session_maker() as session:
        service = GeoJSONCacheService(
            camera_repository=CameraRepository(session),
            cache=get_cache(),
        )
        await service.warmup(force=True)


async def test_video_and_events_endpoints_require_auth() -> None:
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        assert (await client.get("/api/v1/videos")).status_code == 401
        assert (await client.get("/api/v1/filters/videos")).status_code == 401
        assert (await client.get("/api/v1/videos/1")).status_code == 401
        assert (await client.get("/api/v1/videos/1/download")).status_code == 401
        assert (await client.delete("/api/v1/videos/1")).status_code == 401
        assert (
            await client.post(f"/api/v1/cameras/{uuid.uuid4()}/videos")
        ).status_code == 401
        assert (await client.get("/api/v1/events/stream")).status_code == 401


async def test_videos_filters_presigned_urls_and_delete_permissions() -> None:
    tag = uuid.uuid4().hex[:8]
    user_ids: list[str] = []
    refresh_tokens: list[str] = []
    camera_ids: list[uuid.UUID] = []
    video_ids: list[int] = []

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            u1_id, u1_email, u1_token, u1_refresh = await _register_and_login(
                client,
                full_name=f"Иванов Иван {tag}",
                tag=tag,
                label="u1",
            )
            u2_id, u2_email, u2_token, u2_refresh = await _register_and_login(
                client,
                full_name=f"Петров Пётр {tag}",
                tag=tag,
                label="u2",
            )
            u3_id, _, _, u3_refresh = await _register_and_login(
                client,
                full_name=f"Без Загрузок {tag}",
                tag=tag,
                label="u3",
            )
            user_ids = [u1_id, u2_id, u3_id]
            refresh_tokens = [u1_refresh, u2_refresh, u3_refresh]

            h1 = {"Authorization": f"Bearer {u1_token}"}
            h2 = {"Authorization": f"Bearer {u2_token}"}

            async with async_session_maker() as session:
                cam1 = Camera(
                    camera_id=f"VID-{tag}/001",
                    camera_name=f"Камера видео тест 1 {tag}",
                    camera_class_cd=9701,
                    camera_class="Тестовый класс",
                    camera_type_cd=9701,
                    camera_type="Стационарная",
                    model=f"VidModel-{tag}",
                    serial_number=f"VSN-{tag}-1",
                    camera_place_cd=970001,
                    camera_place=f"Тестовая улица, 1 {tag}",
                    latitude=55.75,
                    longitude=37.61,
                    azimuth=90,
                    is_archived=False,
                )
                cam2 = Camera(
                    camera_id=f"VID-{tag}/002",
                    camera_name=f"Камера видео тест 2 {tag}",
                    camera_class_cd=9701,
                    camera_class="Тестовый класс",
                    camera_type_cd=9701,
                    camera_type="Стационарная",
                    model=f"VidModel-{tag}",
                    serial_number=f"VSN-{tag}-2",
                    camera_place_cd=970002,
                    camera_place=f"Тестовая улица, 2 {tag}",
                    latitude=55.76,
                    longitude=37.62,
                    azimuth=180,
                    is_archived=False,
                )
                session.add_all([cam1, cam2])
                await session.flush()

                # 2026-01-10 22:00 UTC == 2026-01-11 01:00 Europe/Moscow
                v1 = Video(
                    name=f"video_alpha_{tag}.mp4",
                    original_filename="альфа_тест.mp4",
                    camera_id=cam1.id,
                    author_id=uuid.UUID(u1_id),
                    duration_sec=30.0,
                    width=1920,
                    height=1080,
                    fps=25.0,
                    time_of_day=TimeOfDay.MORNING,
                    tracing_status=TracingStatus.DONE,
                    file_key=f"videos/{cam1.id}/v1.mp4",
                    frame_key=f"frames/{cam1.id}/v1.jpg",
                    size_bytes=1000,
                    uploaded_at=datetime(2026, 1, 10, 22, 0, tzinfo=timezone.utc),
                )
                # 2026-01-12 10:00 UTC == 2026-01-12 13:00 Europe/Moscow
                v2 = Video(
                    name=f"video_beta_{tag}.mp4",
                    original_filename="beta.mp4",
                    camera_id=cam1.id,
                    author_id=uuid.UUID(u1_id),
                    duration_sec=120.0,
                    width=1280,
                    height=720,
                    fps=30.0,
                    time_of_day=TimeOfDay.NIGHT,
                    tracing_status=TracingStatus.QUEUED,
                    file_key=f"videos/{cam1.id}/v2.mp4",
                    size_bytes=2000,
                    uploaded_at=datetime(2026, 1, 12, 10, 0, tzinfo=timezone.utc),
                )
                # Older queued video for u1 -> queue_position should be 1/2
                v3 = Video(
                    name=f"video_gamma_{tag}.mp4",
                    original_filename="gamma.mp4",
                    camera_id=cam2.id,
                    author_id=uuid.UUID(u1_id),
                    duration_sec=60.0,
                    time_of_day=TimeOfDay.DAY,
                    tracing_status=TracingStatus.QUEUED,
                    file_key=f"videos/{cam2.id}/v3.mp4",
                    size_bytes=3000,
                    uploaded_at=datetime(2026, 1, 11, 10, 0, tzinfo=timezone.utc),
                )
                v4 = Video(
                    name=f"video_delta_{tag}.mp4",
                    original_filename="delta.mp4",
                    camera_id=cam2.id,
                    author_id=uuid.UUID(u2_id),
                    duration_sec=300.0,
                    time_of_day=TimeOfDay.EVENING,
                    tracing_status=TracingStatus.ERROR,
                    tracing_error="Corrupted stream",
                    file_key=f"videos/{cam2.id}/v4.mp4",
                    size_bytes=4000,
                    uploaded_at=datetime(2026, 1, 15, 10, 0, tzinfo=timezone.utc),
                )
                session.add_all([v1, v2, v3, v4])
                await session.flush()

                analysis = Analysis(
                    video_id=v1.id,
                    type=AnalysisType.TRAFFIC,
                    status=AnalysisStatus.DONE,
                    author_id=uuid.UUID(u1_id),
                    result={"total": 10},
                )
                session.add(analysis)
                await session.commit()

                camera_ids = [cam1.id, cam2.id]
                video_ids = [v1.id, v2.id, v3.id, v4.id]
                cam1_id, cam2_id = camera_ids
                v1_id, v2_id, v3_id, v4_id = video_ids
                analysis_id = analysis.id

            await _force_warmup_cache()

            # 1. limit validation (max 200)
            over_limit = await client.get(
                "/api/v1/videos",
                params={"limit": 201},
                headers=h1,
            )
            assert over_limit.status_code == 422

            # 2. date_from / date_to in Europe/Moscow (v1 is 2026-01-11 01:00 MSK)
            date_resp = await client.get(
                "/api/v1/videos",
                params={
                    "q": tag,
                    "date_from": "2026-01-11",
                    "date_to": "2026-01-11",
                    "sort": "uploaded_at_asc",
                },
                headers=h1,
            )
            assert date_resp.status_code == 200, date_resp.text
            date_items = date_resp.json()["items"]
            assert [item["id"] for item in date_items] == [v1_id, v3_id]

            # 3. duration_from / duration_to
            dur_resp = await client.get(
                "/api/v1/videos",
                params={"q": tag, "duration_from": 50, "duration_to": 150},
                headers=h1,
            )
            assert dur_resp.status_code == 200, dur_resp.text
            assert {item["id"] for item in dur_resp.json()["items"]} == {v2_id, v3_id}

            # 4. time_of_day (repeatable)
            tod_resp = await client.get(
                "/api/v1/videos",
                params={"q": tag, "time_of_day": ["morning", "night"]},
                headers=h1,
            )
            assert tod_resp.status_code == 200, tod_resp.text
            assert {item["id"] for item in tod_resp.json()["items"]} == {v1_id, v2_id}

            # 5. tracing_status + queue_position / queue_total
            q_resp = await client.get(
                "/api/v1/videos",
                params={
                    "q": tag,
                    "tracing_status": ["queued"],
                    "sort": "uploaded_at_asc",
                },
                headers=h1,
            )
            assert q_resp.status_code == 200, q_resp.text
            q_items = q_resp.json()["items"]
            assert [item["id"] for item in q_items] == [v3_id, v2_id]
            assert (q_items[0]["queue_position"], q_items[0]["queue_total"]) == (1, 2)
            assert (q_items[1]["queue_position"], q_items[1]["queue_total"]) == (2, 2)
            assert q_items[0]["can_delete"] is True

            # 6. author_id filter + can_delete flag for another user
            aid_resp = await client.get(
                "/api/v1/videos",
                params={"q": tag, "author_id": [u2_id]},
                headers=h1,
            )
            assert aid_resp.status_code == 200, aid_resp.text
            aid_items = aid_resp.json()["items"]
            assert [item["id"] for item in aid_items] == [v4_id]
            assert aid_items[0]["can_delete"] is False

            # 7. author text search by email and full_name
            a_search_email = await client.get(
                "/api/v1/videos",
                params={"q": tag, "author": u2_email},
                headers=h1,
            )
            assert a_search_email.status_code == 200, a_search_email.text
            assert [item["id"] for item in a_search_email.json()["items"]] == [v4_id]

            a_search_name = await client.get(
                "/api/v1/videos",
                params={"q": tag, "author": f"Иванов Иван {tag}"},
                headers=h1,
            )
            assert a_search_name.status_code == 200, a_search_name.text
            assert {item["id"] for item in a_search_name.json()["items"]} == {
                v1_id,
                v2_id,
                v3_id,
            }

            # 8. q + camera_uuid filter
            cam_q_resp = await client.get(
                "/api/v1/videos",
                params={"camera_uuid": str(cam1_id), "q": f"alpha_{tag}"},
                headers=h1,
            )
            assert cam_q_resp.status_code == 200, cam_q_resp.text
            assert [item["id"] for item in cam_q_resp.json()["items"]] == [v1_id]

            # 9. /filters/videos lists upload authors only
            filters_resp = await client.get("/api/v1/filters/videos", headers=h1)
            assert filters_resp.status_code == 200, filters_resp.text
            author_ids_in_filters = {a["id"] for a in filters_resp.json()["authors"]}
            assert u1_id in author_ids_in_filters
            assert u2_id in author_ids_in_filters
            assert u3_id not in author_ids_in_filters

            # 10. Detail with frame_url (presigned GET URL) vs None
            detail_v1 = await client.get(f"/api/v1/videos/{v1_id}", headers=h1)
            assert detail_v1.status_code == 200, detail_v1.text
            assert detail_v1.json()["frame_url"] is not None
            assert "X-Amz-Signature" in detail_v1.json()["frame_url"]

            detail_v2 = await client.get(f"/api/v1/videos/{v2_id}", headers=h1)
            assert detail_v2.status_code == 200, detail_v2.text
            assert detail_v2.json()["frame_url"] is None

            # 11. Download presigned URL (with Cyrillic filename)
            dl_resp = await client.get(f"/api/v1/videos/{v1_id}/download", headers=h1)
            assert dl_resp.status_code == 200, dl_resp.text
            dl_data = dl_resp.json()
            assert dl_data["expires_in"] == 3600
            assert dl_data["filename"] == "альфа_тест.mp4"
            assert "X-Amz-Signature" in dl_data["url"]

            # 12. 403 deleting another user's video
            del_forbidden = await client.delete(f"/api/v1/videos/{v1_id}", headers=h2)
            assert del_forbidden.status_code == 403, del_forbidden.text
            assert del_forbidden.json()["code"] == "VIDEO_DELETE_FORBIDDEN"

            # 13. 204 author delete cascades analyses and updates Redis GeoJSON
            del_ok = await client.delete(f"/api/v1/videos/{v1_id}", headers=h1)
            assert del_ok.status_code == 204, del_ok.text

            # Verify video is gone and analysis was cascaded
            assert (await client.get(f"/api/v1/videos/{v1_id}", headers=h1)).status_code == 404
            async with async_session_maker() as session:
                remaining_analysis = (
                    await session.execute(
                        select(Analysis).where(Analysis.id == analysis_id)
                    )
                ).scalar_one_or_none()
                assert remaining_analysis is None

            # Verify Redis GeoJSON updated cam1 videos_count from 2 to 1
            geo_resp = await client.get("/api/v1/cameras/geojson", headers=h1)
            assert geo_resp.status_code == 200
            by_id = {f["properties"]["id"]: f for f in geo_resp.json()["features"]}
            assert by_id[str(cam1_id)]["properties"]["videos_count"] == 1
            assert by_id[str(cam1_id)]["properties"]["has_video"] is True

            # Deleting cam2's v3/v4 check not needed, but delete v2 to verify has_video=False
            del_v2 = await client.delete(f"/api/v1/videos/{v2_id}", headers=h1)
            assert del_v2.status_code == 204
            geo_resp2 = await client.get("/api/v1/cameras/geojson", headers=h1)
            by_id2 = {f["properties"]["id"]: f for f in geo_resp2.json()["features"]}
            assert by_id2[str(cam1_id)]["properties"]["videos_count"] == 0
            assert by_id2[str(cam1_id)]["properties"]["has_video"] is False
    finally:
        async with async_session_maker() as session:
            if video_ids:
                await session.execute(delete(Video).where(Video.id.in_(video_ids)))
            if camera_ids:
                await session.execute(delete(Camera).where(Camera.id.in_(camera_ids)))
            if user_ids:
                await session.execute(
                    delete(User).where(User.id.in_([uuid.UUID(uid) for uid in user_ids]))
                )
            await session.commit()

        for token in refresh_tokens:
            try:
                claims = decode_token(token, expected_type="refresh")
                await get_cache().delete(jwt_revoked_key(claims["jti"]))
            except Exception:
                pass

        await _force_warmup_cache()
