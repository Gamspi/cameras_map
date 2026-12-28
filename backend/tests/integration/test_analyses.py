import uuid
from datetime import datetime, timezone
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, select

from core.cache.cache import get_cache
from core.cache.cache_keys import CAMERAS_GEOJSON_HASH, jwt_revoked_key
from core.database import async_session_maker
from core.security import decode_token
from data.models.analysis import Analysis, AnalysisStatus, AnalysisType
from data.models.camera import Camera
from data.models.user import User
from data.models.video import TracingStatus, Video
import domain.services.analysis_service as analysis_service_mod
from main import app

pytestmark = pytest.mark.integration


async def _register_and_login(
    client: AsyncClient,
    full_name: str,
    tag: str,
    label: str,
) -> tuple[str, str, str, str]:
    email = f"anl-{label}-{tag}@example.com"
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


async def test_analyses_endpoints_require_auth() -> None:
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        assert (
            await client.post(
                "/api/v1/videos/1/analyses",
                json={"type": "traffic"},
            )
        ).status_code == 401
        assert (
            await client.get(f"/api/v1/cameras/{uuid.uuid4()}/analyses")
        ).status_code == 401


async def test_analyses_create_counter_filters_and_cascade_delete(
    monkeypatch: Any,
) -> None:
    enqueued_ids: list[int] = []
    monkeypatch.setattr(
        analysis_service_mod.run_analysis_task,
        "delay",
        lambda analysis_id: enqueued_ids.append(analysis_id),
    )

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
            u1_id, _, u1_token, u1_refresh = await _register_and_login(
                client,
                full_name=f"Соколов Сергей {tag}",
                tag=tag,
                label="u1",
            )
            u2_id, _, u2_token, u2_refresh = await _register_and_login(
                client,
                full_name=f"Морозова Анна {tag}",
                tag=tag,
                label="u2",
            )
            user_ids = [u1_id, u2_id]
            refresh_tokens = [u1_refresh, u2_refresh]

            h1 = {"Authorization": f"Bearer {u1_token}"}
            h2 = {"Authorization": f"Bearer {u2_token}"}

            async with async_session_maker() as session:
                cam1 = Camera(
                    camera_id=f"ANL-{tag}/001",
                    camera_name=f"Камера анализ 1 {tag}",
                    camera_class_cd=9801,
                    camera_class="Тестовый класс",
                    camera_type_cd=9801,
                    camera_type="Стационарная",
                    model=f"AnlModel-{tag}",
                    serial_number=f"ASN-{tag}-1",
                    camera_place_cd=980001,
                    camera_place=f"Тестовая площадь, 1 {tag}",
                    latitude=55.75,
                    longitude=37.61,
                    azimuth=90,
                    is_archived=False,
                )
                cam2 = Camera(
                    camera_id=f"ANL-{tag}/002",
                    camera_name=f"Камера анализ 2 {tag}",
                    camera_class_cd=9801,
                    camera_class="Тестовый класс",
                    camera_type_cd=9801,
                    camera_type="Стационарная",
                    model=f"AnlModel-{tag}",
                    serial_number=f"ASN-{tag}-2",
                    camera_place_cd=980002,
                    camera_place=f"Тестовая площадь, 2 {tag}",
                    latitude=55.76,
                    longitude=37.62,
                    azimuth=180,
                    is_archived=False,
                )
                cam_archived = Camera(
                    camera_id=f"ANL-{tag}/ARC",
                    camera_name=f"Архивная камера {tag}",
                    camera_class_cd=9801,
                    camera_class="Тестовый класс",
                    camera_type_cd=9801,
                    camera_type="Стационарная",
                    model=f"AnlModel-{tag}",
                    serial_number=f"ASN-{tag}-A",
                    camera_place_cd=980003,
                    camera_place=f"Архивный адрес {tag}",
                    latitude=55.77,
                    longitude=37.63,
                    azimuth=270,
                    is_archived=True,
                )
                session.add_all([cam1, cam2, cam_archived])
                await session.flush()

                v_done_1 = Video(
                    name=f"video_done_1_{tag}.mp4",
                    original_filename="done1.mp4",
                    camera_id=cam1.id,
                    author_id=uuid.UUID(u1_id),
                    tracing_status=TracingStatus.DONE,
                    file_key=f"videos/{cam1.id}/done1.mp4",
                    size_bytes=1000,
                )
                v_done_2 = Video(
                    name=f"video_done_2_{tag}.mp4",
                    original_filename="done2.mp4",
                    camera_id=cam1.id,
                    author_id=uuid.UUID(u1_id),
                    tracing_status=TracingStatus.DONE,
                    file_key=f"videos/{cam1.id}/done2.mp4",
                    size_bytes=1000,
                )
                v_queued = Video(
                    name=f"video_queued_{tag}.mp4",
                    original_filename="queued.mp4",
                    camera_id=cam1.id,
                    author_id=uuid.UUID(u1_id),
                    tracing_status=TracingStatus.QUEUED,
                    file_key=f"videos/{cam1.id}/queued.mp4",
                    size_bytes=1000,
                )
                v_run = Video(
                    name=f"video_run_{tag}.mp4",
                    original_filename="run.mp4",
                    camera_id=cam1.id,
                    author_id=uuid.UUID(u1_id),
                    tracing_status=TracingStatus.RUN,
                    file_key=f"videos/{cam1.id}/run.mp4",
                    size_bytes=1000,
                )
                v_error = Video(
                    name=f"video_error_{tag}.mp4",
                    original_filename="error.mp4",
                    camera_id=cam1.id,
                    author_id=uuid.UUID(u1_id),
                    tracing_status=TracingStatus.ERROR,
                    tracing_error="broken",
                    file_key=f"videos/{cam1.id}/error.mp4",
                    size_bytes=1000,
                )
                v_other_cam = Video(
                    name=f"video_other_cam_{tag}.mp4",
                    original_filename="other.mp4",
                    camera_id=cam2.id,
                    author_id=uuid.UUID(u1_id),
                    tracing_status=TracingStatus.DONE,
                    file_key=f"videos/{cam2.id}/other.mp4",
                    size_bytes=1000,
                )
                session.add_all(
                    [v_done_1, v_done_2, v_queued, v_run, v_error, v_other_cam]
                )
                await session.commit()

                camera_ids = [cam1.id, cam2.id, cam_archived.id]
                video_ids = [
                    v_done_1.id,
                    v_done_2.id,
                    v_queued.id,
                    v_run.id,
                    v_error.id,
                    v_other_cam.id,
                ]
                cam1_id, _, cam_archived_id = camera_ids
                v_done_1_id = v_done_1.id
                v_done_2_id = v_done_2.id
                v_queued_id = v_queued.id
                v_run_id = v_run.id
                v_error_id = v_error.id
                v_other_cam_id = v_other_cam.id

            # 1. 404 missing video and missing/archived camera
            missing_video = await client.post(
                "/api/v1/videos/999999999/analyses",
                json={"type": "traffic"},
                headers=h1,
            )
            assert missing_video.status_code == 404
            assert missing_video.json()["code"] == "VIDEO_NOT_FOUND"

            missing_cam = await client.get(
                f"/api/v1/cameras/{uuid.uuid4()}/analyses",
                headers=h1,
            )
            assert missing_cam.status_code == 404
            assert missing_cam.json()["code"] == "CAMERA_NOT_FOUND"

            archived_cam = await client.get(
                f"/api/v1/cameras/{cam_archived_id}/analyses",
                headers=h1,
            )
            assert archived_cam.status_code == 404
            assert archived_cam.json()["code"] == "CAMERA_NOT_FOUND"

            # 2. 409 when video tracing_status is queued / run / error
            for not_ready_id in (v_queued_id, v_run_id, v_error_id):
                resp = await client.post(
                    f"/api/v1/videos/{not_ready_id}/analyses",
                    json={"type": "traffic"},
                    headers=h1,
                )
                assert resp.status_code == 409, resp.text
                assert resp.json()["code"] == "TRACING_NOT_READY"

            # 3. 202 when video is done + atomic counter increment
            r1 = await client.post(
                f"/api/v1/videos/{v_done_1_id}/analyses",
                json={"type": "traffic"},
                headers=h1,
            )
            assert r1.status_code == 202, r1.text
            d1 = r1.json()
            assert d1["video_id"] == v_done_1_id
            assert d1["video_name"] == f"video_done_1_{tag}.mp4"
            assert d1["type"] == "traffic"
            assert d1["status"] == "queued"
            assert d1["author"]["id"] == u1_id
            assert d1["result"] is None
            assert d1["error"] is None
            assert d1["finished_at"] is None

            r2 = await client.post(
                f"/api/v1/videos/{v_done_1_id}/analyses",
                json={"type": "speed"},
                headers=h2,
            )
            assert r2.status_code == 202, r2.text
            d2 = r2.json()
            assert d2["type"] == "speed"
            assert d2["author"]["id"] == u2_id

            # Verify counter == 2 in DB and API
            vid_detail = await client.get(f"/api/v1/videos/{v_done_1_id}", headers=h1)
            assert vid_detail.status_code == 200
            assert vid_detail.json()["counter"] == 2
            assert enqueued_ids == [d1["id"], d2["id"]]

            # Seed additional analyses with controlled timestamps/statuses for filters
            async with async_session_maker() as session:
                a_old_done = Analysis(
                    video_id=v_done_2_id,
                    type=AnalysisType.TRAFFIC,
                    status=AnalysisStatus.DONE,
                    author_id=uuid.UUID(u2_id),
                    result={"total": 100, "by_class": {"car": 100}},
                    # 2026-02-10 22:00 UTC == 2026-02-11 01:00 Europe/Moscow
                    created_at=datetime(2026, 2, 10, 22, 0, tzinfo=timezone.utc),
                    finished_at=datetime(2026, 2, 10, 22, 1, tzinfo=timezone.utc),
                )
                a_err = Analysis(
                    video_id=v_done_2_id,
                    type=AnalysisType.SPEED,
                    status=AnalysisStatus.ERROR,
                    author_id=uuid.UUID(u1_id),
                    error="timeout",
                    created_at=datetime(2026, 2, 12, 10, 0, tzinfo=timezone.utc),
                    finished_at=datetime(2026, 2, 12, 10, 1, tzinfo=timezone.utc),
                )
                a_other_cam = Analysis(
                    video_id=v_other_cam_id,
                    type=AnalysisType.TRAFFIC,
                    status=AnalysisStatus.DONE,
                    author_id=uuid.UUID(u1_id),
                    result={"total": 5, "by_class": {"car": 5}},
                    created_at=datetime(2026, 2, 11, 10, 0, tzinfo=timezone.utc),
                )
                session.add_all([a_old_done, a_err, a_other_cam])
                await session.commit()
                a_old_done_id = a_old_done.id
                a_err_id = a_err.id
                a_other_cam_id = a_other_cam.id

            # 4. limit=201 -> 422
            over_limit = await client.get(
                f"/api/v1/cameras/{cam1_id}/analyses",
                params={"limit": 201},
                headers=h1,
            )
            assert over_limit.status_code == 422

            # 5. Unfiltered camera list excludes other camera
            all_cam1 = await client.get(
                f"/api/v1/cameras/{cam1_id}/analyses",
                headers=h1,
            )
            assert all_cam1.status_code == 200, all_cam1.text
            all_data = all_cam1.json()
            assert all_data["total"] == 4
            returned_ids = {item["id"] for item in all_data["items"]}
            assert returned_ids == {d1["id"], d2["id"], a_old_done_id, a_err_id}
            assert a_other_cam_id not in returned_ids

            # 6. Filters: type, status, date_from/date_to (MSK), author_id, video_id
            by_type = await client.get(
                f"/api/v1/cameras/{cam1_id}/analyses",
                params={"type": ["speed"]},
                headers=h1,
            )
            assert by_type.status_code == 200
            assert by_type.json()["total"] == 2
            assert {i["id"] for i in by_type.json()["items"]} == {d2["id"], a_err_id}

            by_status = await client.get(
                f"/api/v1/cameras/{cam1_id}/analyses",
                params={"status": ["done", "error"]},
                headers=h1,
            )
            assert by_status.status_code == 200
            assert by_status.json()["total"] == 2
            assert {i["id"] for i in by_status.json()["items"]} == {
                a_old_done_id,
                a_err_id,
            }

            by_date_msk = await client.get(
                f"/api/v1/cameras/{cam1_id}/analyses",
                params={"date_from": "2026-02-11", "date_to": "2026-02-11"},
                headers=h1,
            )
            assert by_date_msk.status_code == 200
            assert by_date_msk.json()["total"] == 1
            assert [i["id"] for i in by_date_msk.json()["items"]] == [a_old_done_id]

            by_author = await client.get(
                f"/api/v1/cameras/{cam1_id}/analyses",
                params={"author_id": [u2_id]},
                headers=h1,
            )
            assert by_author.status_code == 200
            assert by_author.json()["total"] == 2
            assert {i["id"] for i in by_author.json()["items"]} == {
                d2["id"],
                a_old_done_id,
            }

            by_video = await client.get(
                f"/api/v1/cameras/{cam1_id}/analyses",
                params={"video_id": v_done_1_id},
                headers=h1,
            )
            assert by_video.status_code == 200
            assert by_video.json()["total"] == 2
            assert {i["id"] for i in by_video.json()["items"]} == {d1["id"], d2["id"]}

            # 7. Cascade delete when video is deleted
            del_resp = await client.delete(
                f"/api/v1/videos/{v_done_1_id}",
                headers=h1,
            )
            assert del_resp.status_code == 204, del_resp.text

            async with async_session_maker() as session:
                remaining = (
                    await session.execute(
                        select(Analysis.id).where(Analysis.id.in_([d1["id"], d2["id"]]))
                    )
                ).scalars().all()
                assert remaining == []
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

        if camera_ids:
            try:
                await get_cache().hdel(
                    CAMERAS_GEOJSON_HASH, *(str(cid) for cid in camera_ids)
                )
            except Exception:
                pass

        for token in refresh_tokens:
            try:
                claims = decode_token(token, expected_type="refresh")
                await get_cache().delete(jwt_revoked_key(claims["jti"]))
            except Exception:
                pass
