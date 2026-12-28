import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete

from core.cache.cache import get_cache
from core.cache.cache_keys import jwt_revoked_key
from core.database import async_session_maker
from core.security import decode_token
from data.models.camera import Camera
from data.models.user import User
from data.models.video import TracingStatus, Video
from data.repositories.camera_repository import CameraRepository
from domain.services.geojson_cache_service import GeoJSONCacheService
from main import app

pytestmark = pytest.mark.integration


async def _register_and_login(client: AsyncClient) -> tuple[str, str, str]:
    email = f"cam-test-{uuid.uuid4().hex}@example.com"
    password = "StrongPassword123!"
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": "Тестовый Оператор Камер",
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
    return user_id, tokens["access_token"], tokens["refresh_token"]


async def _force_warmup_cache() -> None:
    async with async_session_maker() as session:
        service = GeoJSONCacheService(
            camera_repository=CameraRepository(session),
            cache=get_cache(),
        )
        await service.warmup(force=True)


async def test_cameras_endpoints_require_auth() -> None:
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        assert (await client.get("/api/v1/cameras/geojson")).status_code == 401
        assert (await client.get("/api/v1/cameras")).status_code == 401
        assert (await client.get(f"/api/v1/cameras/{uuid.uuid4()}")).status_code == 401
        assert (await client.get("/api/v1/filters/cameras")).status_code == 401


async def test_cameras_geojson_filters_detail_and_grouping() -> None:
    tag = uuid.uuid4().hex[:8]
    place_cd_1 = 980001
    place_cd_2 = 980002
    model_a = f"TestModelA-{tag}"
    model_b = f"TestModelB-{tag}"
    archived_model = f"ArchivedModel-{tag}"
    type_cd_a = 9801
    type_cd_b = 9802
    class_cd_a = 9901
    class_cd_b = 9902
    unique_word = f"кутузовскаяуникальная{tag}"

    camera_ids: list[uuid.UUID] = []
    video_ids: list[int] = []
    user_id: str | None = None
    refresh_token: str | None = None

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            user_id, access_token, refresh_token = await _register_and_login(client)
            headers = {"Authorization": f"Bearer {access_token}"}

            async with async_session_maker() as session:
                cam1 = Camera(
                    camera_id=f"TST-{tag}/001",
                    camera_name=f"Камера {unique_word} запад",
                    camera_class_cd=class_cd_a,
                    camera_class=f"Класс A {tag}",
                    camera_type_cd=type_cd_a,
                    camera_type=f"Тип A {tag}",
                    model=model_a,
                    serial_number=f"SN-{tag}-1",
                    camera_place_cd=place_cd_1,
                    camera_place=f"Кутузовский проспект, д. 10 {tag}",
                    latitude=55.741,
                    longitude=37.531,
                    azimuth=45,
                    is_archived=False,
                )
                cam2 = Camera(
                    camera_id=f"TST-{tag}/002",
                    camera_name=f"Камера {unique_word} восток",
                    camera_class_cd=class_cd_a,
                    camera_class=f"Класс A {tag}",
                    camera_type_cd=type_cd_a,
                    camera_type=f"Тип A {tag}",
                    model=model_a,
                    serial_number=f"SN-{tag}-2",
                    camera_place_cd=place_cd_1,
                    camera_place=f"Кутузовский проспект, д. 10 {tag}",
                    latitude=55.742,
                    longitude=37.532,
                    azimuth=180,
                    is_archived=False,
                )
                cam3 = Camera(
                    camera_id=f"TST-{tag}/003",
                    camera_name=f"Камера удалённая {tag}",
                    camera_class_cd=class_cd_b,
                    camera_class=f"Класс B {tag}",
                    camera_type_cd=type_cd_b,
                    camera_type=f"Тип B {tag}",
                    model=model_b,
                    serial_number=f"SN-{tag}-3",
                    camera_place_cd=place_cd_2,
                    camera_place=f"Волоколамское шоссе, д. 50 {tag}",
                    latitude=55.825,
                    longitude=37.435,
                    azimuth=270,
                    is_archived=False,
                )
                cam_archived = Camera(
                    camera_id=f"TST-{tag}/ARCH",
                    camera_name=f"Архивная камера {unique_word}",
                    camera_class_cd=9999,
                    camera_class=f"Архивный класс {tag}",
                    camera_type_cd=9999,
                    camera_type=f"Архивный тип {tag}",
                    model=archived_model,
                    serial_number=f"SN-{tag}-A",
                    camera_place_cd=place_cd_1,
                    camera_place=f"Архивный адрес {tag}",
                    latitude=55.7415,
                    longitude=37.5315,
                    azimuth=0,
                    is_archived=True,
                )
                session.add_all([cam1, cam2, cam3, cam_archived])
                await session.flush()

                vid1 = Video(
                    name=f"video_test_{tag}_1.mp4",
                    original_filename="test1.mp4",
                    camera_id=cam1.id,
                    author_id=uuid.UUID(user_id),
                    tracing_status=TracingStatus.DONE,
                    file_key=f"videos/{cam1.id}/test1.mp4",
                    size_bytes=1024,
                )
                vid2 = Video(
                    name=f"video_test_{tag}_2.mp4",
                    original_filename="test2.mp4",
                    camera_id=cam1.id,
                    author_id=uuid.UUID(user_id),
                    tracing_status=TracingStatus.QUEUED,
                    file_key=f"videos/{cam1.id}/test2.mp4",
                    size_bytes=2048,
                )
                session.add_all([vid1, vid2])
                await session.commit()

                camera_ids = [cam1.id, cam2.id, cam3.id, cam_archived.id]
                video_ids = [vid1.id, vid2.id]
                cam1_id, cam2_id, cam3_id, arch_id = camera_ids

            await _force_warmup_cache()

            # 1. GeoJSON returns non-archived cameras with [lon, lat]
            geo_resp = await client.get("/api/v1/cameras/geojson", headers=headers)
            assert geo_resp.status_code == 200, geo_resp.text
            geo_data = geo_resp.json()
            assert geo_data["type"] == "FeatureCollection"
            by_id = {f["properties"]["id"]: f for f in geo_data["features"]}
            assert str(cam1_id) in by_id
            assert str(cam2_id) in by_id
            assert str(cam3_id) in by_id
            assert str(arch_id) not in by_id
            assert by_id[str(cam1_id)]["geometry"]["coordinates"] == [37.531, 55.741]
            assert by_id[str(cam1_id)]["properties"]["videos_count"] == 2
            assert by_id[str(cam1_id)]["properties"]["has_video"] is True
            assert by_id[str(cam2_id)]["properties"]["videos_count"] == 0
            assert by_id[str(cam2_id)]["properties"]["has_video"] is False

            # 2. GeoJSON bbox filtering
            bbox_resp = await client.get(
                "/api/v1/cameras/geojson",
                params={"bbox": "37.530,55.740,37.533,55.743"},
                headers=headers,
            )
            assert bbox_resp.status_code == 200
            bbox_ids = {f["properties"]["id"] for f in bbox_resp.json()["features"]}
            assert str(cam1_id) in bbox_ids
            assert str(cam2_id) in bbox_ids
            assert str(cam3_id) not in bbox_ids
            assert str(arch_id) not in bbox_ids

            # 3. Invalid bbox -> 400
            bad_bbox = await client.get(
                "/api/v1/cameras/geojson",
                params={"bbox": "38.0,55.0,37.0,56.0"},
                headers=headers,
            )
            assert bad_bbox.status_code == 400
            assert bad_bbox.json()["code"] == "INVALID_BBOX"

            # 4. Pagination limit validation (limit=101 -> 422)
            over_limit = await client.get(
                "/api/v1/cameras",
                params={"limit": 101},
                headers=headers,
            )
            assert over_limit.status_code == 422

            # 5. FTS search q + group_by_place=true
            search_resp = await client.get(
                "/api/v1/cameras",
                params={"q": unique_word, "group_by_place": "true", "limit": 10},
                headers=headers,
            )
            assert search_resp.status_code == 200, search_resp.text
            search_data = search_resp.json()
            assert search_data["total"] == 2
            assert len(search_data["items"]) == 2
            assert search_data["groups"] is not None
            assert len(search_data["groups"]) == 1
            group = search_data["groups"][0]
            assert group["camera_place_cd"] == place_cd_1
            assert group["cameras_count"] == 2
            assert group["videos_count"] == 2
            assert group["has_video"] is True

            # 6. Filters: model, camera_type_cd, camera_class_cd, videos_from/to
            filtered_resp = await client.get(
                "/api/v1/cameras",
                params={
                    "model": [model_a],
                    "camera_type_cd": [type_cd_a],
                    "camera_class_cd": [class_cd_a],
                    "videos_from": 1,
                    "videos_to": 3,
                },
                headers=headers,
            )
            assert filtered_resp.status_code == 200, filtered_resp.text
            filtered_data = filtered_resp.json()
            assert filtered_data["total"] == 1
            assert filtered_data["items"][0]["id"] == str(cam1_id)
            assert filtered_data["groups"] is None

            # 7. Camera detail (200 & 404)
            detail_ok = await client.get(f"/api/v1/cameras/{cam1_id}", headers=headers)
            assert detail_ok.status_code == 200, detail_ok.text
            assert detail_ok.json()["camera_id"] == f"TST-{tag}/001"
            assert detail_ok.json()["videos_count"] == 2
            assert detail_ok.json()["is_archived"] is False

            detail_arch = await client.get(f"/api/v1/cameras/{arch_id}", headers=headers)
            assert detail_arch.status_code == 404
            assert detail_arch.json()["code"] == "CAMERA_NOT_FOUND"

            detail_missing = await client.get(
                f"/api/v1/cameras/{uuid.uuid4()}",
                headers=headers,
            )
            assert detail_missing.status_code == 404
            assert detail_missing.json()["code"] == "CAMERA_NOT_FOUND"

            # 8. Filter options exclude archived cameras
            filters_resp = await client.get("/api/v1/filters/cameras", headers=headers)
            assert filters_resp.status_code == 200, filters_resp.text
            filters_data = filters_resp.json()
            assert model_a in filters_data["models"]
            assert model_b in filters_data["models"]
            assert archived_model not in filters_data["models"]
            type_cds = [t["cd"] for t in filters_data["types"]]
            class_cds = [c["cd"] for c in filters_data["classes"]]
            assert type_cd_a in type_cds
            assert type_cd_b in type_cds
            assert 9999 not in type_cds
            assert class_cd_a in class_cds
            assert class_cd_b in class_cds
            assert 9999 not in class_cds
    finally:
        async with async_session_maker() as session:
            if video_ids:
                await session.execute(delete(Video).where(Video.id.in_(video_ids)))
            if camera_ids:
                await session.execute(delete(Camera).where(Camera.id.in_(camera_ids)))
            if user_id:
                await session.execute(delete(User).where(User.id == uuid.UUID(user_id)))
            await session.commit()

        if refresh_token:
            try:
                claims = decode_token(refresh_token, expected_type="refresh")
                await get_cache().delete(jwt_revoked_key(claims["jti"]))
            except Exception:
                pass

        await _force_warmup_cache()
