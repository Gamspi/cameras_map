import asyncio
import shutil
import subprocess
import uuid
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import httpx
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, select

from core.cache.cache import get_cache
from core.cache.cache_keys import jwt_revoked_key, multipart_upload_key
from core.config import get_minio_settings, settings
from core.database import async_session_maker
from core.security import decode_token
from data.models.camera import Camera
from data.models.user import User
from data.models.video import TracingStatus, Video
from data.repositories.camera_repository import CameraRepository
from domain.services.geojson_cache_service import GeoJSONCacheService
import domain.services.video_service as video_service_mod
from main import app
from storage.minio_service import get_minio_service
from tasks.video_processing import process_single_video

pytestmark = pytest.mark.integration

HAS_MEDIA_TOOLS = (
    shutil.which("ffmpeg") is not None and shutil.which("ffprobe") is not None
)


async def _register_and_login(
    client: AsyncClient,
    tag: str,
    label: str,
) -> tuple[str, str, str]:
    email = f"mp-{label}-{tag}@example.com"
    password = "StrongPassword123!"
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "full_name": f"Multipart {label} {tag}",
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


def _make_valid_mp4(path: Path) -> bytes:
    proc = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=c=green:s=320x240:d=1:r=10",
            "-c:v",
            "mpeg4",
            "-pix_fmt",
            "yuv420p",
            str(path),
        ],
        shell=False,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert proc.returncode == 0, f"ffmpeg failed: {proc.stderr}"
    return path.read_bytes()


async def _put_presigned_part(presigned_url: str, payload: bytes) -> str:
    minio_settings = get_minio_settings()
    parsed = urlsplit(presigned_url)
    async with httpx.AsyncClient(timeout=30.0) as http_client:
        try:
            resp = await http_client.put(presigned_url, content=payload)
        except httpx.ConnectError:
            raw_internal = minio_settings.MINIO_ENDPOINT.strip()
            if raw_internal.startswith(("http://", "https://")):
                internal_parsed = urlsplit(raw_internal)
                scheme = internal_parsed.scheme
                netloc = internal_parsed.netloc
            else:
                scheme = "https" if minio_settings.MINIO_SECURE else "http"
                netloc = raw_internal.rstrip("/")
            target_url = urlunsplit(
                (scheme, netloc, parsed.path, parsed.query, parsed.fragment)
            )
            resp = await http_client.put(
                target_url,
                content=payload,
                headers={"Host": parsed.netloc},
            )
    assert resp.status_code == 200, f"Presigned PUT failed: {resp.status_code} {resp.text}"
    etag = resp.headers.get("ETag")
    assert etag, "MinIO PUT response missing ETag header"
    return etag


async def test_multipart_endpoints_require_auth() -> None:
    cam_id = uuid.uuid4()
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        assert (
            await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/init",
                json={"filename": "clip.mp4", "size_bytes": 1024},
            )
        ).status_code == 401
        assert (
            await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/complete",
                json={
                    "upload_id": "missing",
                    "parts": [{"part_number": 1, "etag": "abc"}],
                },
            )
        ).status_code == 401
        assert (
            await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/abort",
                json={"upload_id": "missing"},
            )
        ).status_code == 401


async def test_multipart_init_validation_abort_and_forbidden(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    tag = uuid.uuid4().hex[:8]
    user_ids: list[str] = []
    refresh_tokens: list[str] = []
    camera_ids: list[uuid.UUID] = []
    upload_ids: list[str] = []

    monkeypatch.setattr(
        video_service_mod.process_next_user_video,
        "delay",
        lambda author_id: None,
    )
    monkeypatch.setattr(settings, "TRACING_SIM_MIN_SEC", 0.0)
    monkeypatch.setattr(settings, "TRACING_SIM_MAX_SEC", 0.0)

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            u1_id, u1_token, u1_refresh = await _register_and_login(client, tag, "u1")
            u2_id, u2_token, u2_refresh = await _register_and_login(client, tag, "u2")
            user_ids = [u1_id, u2_id]
            refresh_tokens = [u1_refresh, u2_refresh]

            h1 = {"Authorization": f"Bearer {u1_token}"}
            h2 = {"Authorization": f"Bearer {u2_token}"}

            async with async_session_maker() as session:
                cam = Camera(
                    camera_id=f"MP-{tag}/001",
                    camera_name=f"Multipart camera {tag}",
                    camera_class_cd=9701,
                    camera_class="Test class",
                    camera_type_cd=9701,
                    camera_type="Fixed",
                    model=f"MpModel-{tag}",
                    serial_number=f"MPSN-{tag}-1",
                    camera_place_cd=970010,
                    camera_place=f"Multipart street, 1 {tag}",
                    latitude=55.75,
                    longitude=37.61,
                    azimuth=90,
                    is_archived=False,
                )
                session.add(cam)
                await session.commit()
                await session.refresh(cam)
                cam_id = cam.id
                camera_ids.append(cam_id)

            # 1. Init validation: missing camera, bad extension, oversized file
            missing_cam = await client.post(
                f"/api/v1/cameras/{uuid.uuid4()}/videos/multipart/init",
                json={"filename": "clip.mp4", "size_bytes": 1024},
                headers=h1,
            )
            assert missing_cam.status_code == 404, missing_cam.text

            bad_ext = await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/init",
                json={"filename": "clip.mov", "size_bytes": 1024},
                headers=h1,
            )
            assert bad_ext.status_code == 400, bad_ext.text
            assert bad_ext.json()["code"] == "MULTIPART_UPLOAD_ERROR"

            oversized = await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/init",
                json={
                    "filename": "huge.mp4",
                    "size_bytes": settings.MAX_VIDEO_SIZE_BYTES + 1,
                },
                headers=h1,
            )
            assert oversized.status_code == 400, oversized.text
            assert oversized.json()["code"] == "MULTIPART_UPLOAD_ERROR"

            # 2. Forbidden complete/abort for another user
            init_forb = await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/init",
                json={"filename": "owner_clip.mp4", "size_bytes": 1024},
                headers=h1,
            )
            assert init_forb.status_code == 201, init_forb.text
            forb_data = init_forb.json()
            forb_upload_id = forb_data["upload_id"]
            upload_ids.append(forb_upload_id)

            forb_complete = await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/complete",
                json={
                    "upload_id": forb_upload_id,
                    "parts": [{"part_number": 1, "etag": "deadbeef"}],
                },
                headers=h2,
            )
            assert forb_complete.status_code == 403, forb_complete.text
            assert forb_complete.json()["code"] == "UPLOAD_SESSION_FORBIDDEN"

            forb_abort = await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/abort",
                json={"upload_id": forb_upload_id},
                headers=h2,
            )
            assert forb_abort.status_code == 403, forb_abort.text
            assert forb_abort.json()["code"] == "UPLOAD_SESSION_FORBIDDEN"

            # 3. Owner abort -> 204 -> complete returns 404
            abort_ok = await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/abort",
                json={"upload_id": forb_upload_id},
                headers=h1,
            )
            assert abort_ok.status_code == 204, abort_ok.text

            complete_after_abort = await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/complete",
                json={
                    "upload_id": forb_upload_id,
                    "parts": [{"part_number": 1, "etag": "deadbeef"}],
                },
                headers=h1,
            )
            assert complete_after_abort.status_code == 404, complete_after_abort.text
            assert complete_after_abort.json()["code"] == "UPLOAD_SESSION_NOT_FOUND"

            # Idempotent second abort
            abort_again = await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/abort",
                json={"upload_id": forb_upload_id},
                headers=h1,
            )
            assert abort_again.status_code == 204, abort_again.text
    finally:
        for uid in upload_ids:
            try:
                await get_cache().delete(multipart_upload_key(uid))
            except Exception:
                pass

        async with async_session_maker() as session:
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


@pytest.mark.skipif(not HAS_MEDIA_TOOLS, reason="ffmpeg/ffprobe not installed")
async def test_multipart_complete_and_worker_done(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    tag = uuid.uuid4().hex[:8]
    user_ids: list[str] = []
    refresh_tokens: list[str] = []
    camera_ids: list[uuid.UUID] = []
    video_ids: list[int] = []
    object_keys: list[str] = []
    frame_keys: list[str] = []
    upload_ids: list[str] = []

    monkeypatch.setattr(
        video_service_mod.process_next_user_video,
        "delay",
        lambda author_id: None,
    )
    monkeypatch.setattr(settings, "TRACING_SIM_MIN_SEC", 0.0)
    monkeypatch.setattr(settings, "TRACING_SIM_MAX_SEC", 0.0)

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            u1_id, u1_token, u1_refresh = await _register_and_login(client, tag, "w1")
            user_ids = [u1_id]
            refresh_tokens = [u1_refresh]
            h1 = {"Authorization": f"Bearer {u1_token}"}

            async with async_session_maker() as session:
                cam = Camera(
                    camera_id=f"MPW-{tag}/001",
                    camera_name=f"Multipart worker camera {tag}",
                    camera_class_cd=9701,
                    camera_class="Test class",
                    camera_type_cd=9701,
                    camera_type="Fixed",
                    model=f"MpModel-{tag}",
                    serial_number=f"MPWSN-{tag}-1",
                    camera_place_cd=970011,
                    camera_place=f"Multipart worker street, 1 {tag}",
                    latitude=55.75,
                    longitude=37.61,
                    azimuth=90,
                    is_archived=False,
                )
                session.add(cam)
                await session.commit()
                await session.refresh(cam)
                cam_id = cam.id
                camera_ids.append(cam_id)

            payload = _make_valid_mp4(tmp_path / f"sample_{tag}.mp4")
            init_ok = await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/init",
                json={"filename": f"clip_{tag}.mp4", "size_bytes": len(payload)},
                headers=h1,
            )
            assert init_ok.status_code == 201, init_ok.text
            init_data = init_ok.json()
            upload_id = init_data["upload_id"]
            object_key = init_data["object_key"]
            upload_ids.append(upload_id)
            object_keys.append(object_key)
            assert init_data["total_parts"] == 1
            assert len(init_data["parts"]) == 1

            etag = await _put_presigned_part(init_data["parts"][0]["url"], payload)

            complete_ok = await client.post(
                f"/api/v1/cameras/{cam_id}/videos/multipart/complete",
                json={
                    "upload_id": upload_id,
                    "parts": [{"part_number": 1, "etag": etag}],
                },
                headers=h1,
            )
            assert complete_ok.status_code == 202, complete_ok.text
            accepted = complete_ok.json()
            video_id = accepted["id"]
            video_ids.append(video_id)
            assert accepted["tracing_status"] == TracingStatus.QUEUED.value
            assert accepted["size_bytes"] == len(payload)

            await asyncio.to_thread(
                process_single_video,
                video_id,
                uuid.UUID(u1_id),
                cam_id,
                object_key,
            )

            async with async_session_maker() as session:
                video = (
                    await session.execute(select(Video).where(Video.id == video_id))
                ).scalar_one()
                assert video.tracing_status == TracingStatus.DONE, video.tracing_error
                assert video.duration_sec is not None and video.duration_sec > 0
                assert video.width == 320
                assert video.height == 240
                if video.frame_key:
                    frame_keys.append(video.frame_key)
    finally:
        minio = get_minio_service()
        minio_settings = get_minio_settings()
        for key in object_keys:
            try:
                minio.delete_file(minio_settings.MINIO_BUCKET_VIDEOS, key)
            except Exception:
                pass
        for key in frame_keys:
            try:
                minio.delete_file(minio_settings.MINIO_BUCKET_FRAMES, key)
            except Exception:
                pass

        for uid in upload_ids:
            try:
                await get_cache().delete(multipart_upload_key(uid))
            except Exception:
                pass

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
