import asyncio
import logging
import math
import os
import re
import uuid
from datetime import date
from urllib.parse import quote

from fastapi import UploadFile
from minio.error import S3Error

from api.v1.schemas.videos import (
    AcceptedVideoItem,
    MultipartCompletedPart,
    MultipartInitResponse,
    MultipartPartUrl,
    RejectedFileItem,
    VideoDetailResponse,
    VideoDownloadResponse,
    VideoFiltersResponse,
    VideoListResponse,
    VideoUploadResponse,
)
from core.cache.cache import RedisCache
from core.cache.cache_keys import multipart_upload_key
from core.config import get_minio_settings, settings
from data.models.user import User
from data.models.video import TimeOfDay, TracingStatus, Video
from data.repositories.camera_repository import CameraRepository
from data.repositories.video_repository import VideoRepository
from domain.exceptions.camera_exceptions import CameraNotFoundException
from domain.exceptions.video_exceptions import (
    MultipartUploadException,
    UploadSessionForbiddenException,
    UploadSessionNotFoundException,
    VideoDeleteForbiddenException,
    VideoNotFoundException,
)
from domain.mappers.video_mapper import VideoMapper
from domain.services.events_service import EventsService
from domain.services.geojson_cache_service import GeoJSONCacheService
from domain.services.media_service import (
    VideoValidationError,
    cleanup_temp_file,
    save_upload_to_temp,
    validate_mp4_file,
)
from storage.minio_service import MinIOService
from tasks.video_processing import process_next_user_video

logger = logging.getLogger(__name__)

_PRESIGNED_URL_TTL_SEC = 3600
MULTIPART_PART_SIZE_BYTES = 10 * 1024 * 1024  # 10 MiB
MULTIPART_SESSION_TTL_SEC = 24 * 3600
MULTIPART_URL_EXPIRES_SEC = 7200
_MAX_SANITIZED_LEN = 150
_UNSAFE_FILENAME_RE = re.compile(r'[\x00-\x1f\x7f<>:"/\\|?*]+')


def sanitize_filename(filename: str) -> str:
    """Strip path traversal, replace unsafe characters, and cap length at 150 chars."""
    base = os.path.basename(filename.replace("\\", "/")).strip()
    cleaned = _UNSAFE_FILENAME_RE.sub("_", base)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .")

    stem, ext = os.path.splitext(cleaned)
    if ext.lower() != ".mp4":
        stem = cleaned
    suffix = ".mp4"
    stem = stem.strip(" .")
    if not stem:
        stem = "video"

    max_stem_len = _MAX_SANITIZED_LEN - len(suffix)
    if len(stem) > max_stem_len:
        stem = stem[:max_stem_len].rstrip(" ._") or "video"
    return f"{stem}{suffix}"


def _build_content_disposition(filename: str) -> str:
    """Build RFC 5987 Content-Disposition header safe for Cyrillic/Unicode filenames."""
    base = os.path.basename(filename.replace("\\", "/"))
    base = re.sub(r"[\r\n]+", " ", base).strip() or "video.mp4"
    ascii_fallback = (
        base.encode("ascii", errors="replace")
        .decode("ascii")
        .replace('"', "_")
        .replace("\\", "_")
    )
    encoded = quote(base, safe="")
    return f"attachment; filename=\"{ascii_fallback}\"; filename*=UTF-8''{encoded}"


class VideoService:
    def __init__(
        self,
        video_repository: VideoRepository,
        camera_repository: CameraRepository,
        geojson_cache: GeoJSONCacheService,
        minio_service: MinIOService,
        events_service: EventsService,
        cache: RedisCache | None = None,
    ):
        self.video_repository = video_repository
        self.camera_repository = camera_repository
        self.geojson_cache = geojson_cache
        self.minio_service = minio_service
        self.events_service = events_service
        self.cache = cache if cache is not None else events_service.cache

    async def _publish_camera_updated(
        self,
        camera,
        feature: dict | None,
        fallback_count: int,
    ) -> None:
        if feature is not None:
            props = feature["properties"]
            camera_payload = {
                "id": props["id"],
                "camera_id": props["camera_id"],
                "has_video": props["has_video"],
                "videos_count": props["videos_count"],
            }
        else:
            camera_payload = {
                "id": str(camera.id),
                "camera_id": camera.camera_id,
                "has_video": True,
                "videos_count": fallback_count,
            }
        await self.events_service.publish("camera.updated", camera_payload)

    async def init_multipart_upload(
        self,
        camera_uuid: uuid.UUID,
        filename: str,
        size_bytes: int,
        current_user: User,
    ) -> MultipartInitResponse:
        camera_row = await self.camera_repository.get_camera_with_count(
            camera_uuid,
            include_archived=False,
        )
        if camera_row is None:
            raise CameraNotFoundException(camera_uuid)

        raw_filename = filename.strip()
        if not raw_filename.lower().endswith(".mp4"):
            raise MultipartUploadException(
                "Поддерживаются только файлы с расширением .mp4"
            )

        if size_bytes <= 0 or size_bytes > settings.MAX_VIDEO_SIZE_BYTES:
            raise MultipartUploadException(
                f"Размер файла должен быть от 1 до {settings.MAX_VIDEO_SIZE_BYTES} байт"
            )

        sanitized = sanitize_filename(raw_filename)
        original_name = (
            os.path.basename(raw_filename.replace("\\", "/")).strip() or sanitized
        )
        object_key = f"videos/{camera_uuid}/mp4/{uuid.uuid4().hex}.mp4"
        minio_settings = get_minio_settings()
        bucket = minio_settings.MINIO_BUCKET_VIDEOS

        upload_id = await asyncio.to_thread(
            self.minio_service.create_multipart_upload,
            bucket,
            object_key,
            "video/mp4",
        )
        total_parts = max(1, math.ceil(size_bytes / MULTIPART_PART_SIZE_BYTES))

        def _build_part_urls() -> list[MultipartPartUrl]:
            return [
                MultipartPartUrl(
                    part_number=part_number,
                    url=self.minio_service.get_presigned_upload_part_url(
                        bucket=bucket,
                        object_name=object_key,
                        upload_id=upload_id,
                        part_number=part_number,
                        expires_seconds=MULTIPART_URL_EXPIRES_SEC,
                    ),
                )
                for part_number in range(1, total_parts + 1)
            ]

        parts = await asyncio.to_thread(_build_part_urls)

        session_data = {
            "upload_id": upload_id,
            "camera_id": str(camera_uuid),
            "author_id": str(current_user.id),
            "bucket": bucket,
            "object_key": object_key,
            "filename": original_name,
            "sanitized_filename": sanitized,
            "size_bytes": size_bytes,
            "part_size": MULTIPART_PART_SIZE_BYTES,
            "total_parts": total_parts,
        }
        await self.cache.set(
            multipart_upload_key(upload_id),
            session_data,
            ttl=MULTIPART_SESSION_TTL_SEC,
        )

        return MultipartInitResponse(
            upload_id=upload_id,
            camera_id=camera_uuid,
            object_key=object_key,
            filename=original_name,
            part_size=MULTIPART_PART_SIZE_BYTES,
            total_parts=total_parts,
            expires_in=MULTIPART_URL_EXPIRES_SEC,
            parts=parts,
        )

    async def complete_multipart_upload(
        self,
        camera_uuid: uuid.UUID,
        upload_id: str,
        parts: list[MultipartCompletedPart],
        current_user: User,
    ) -> AcceptedVideoItem:
        session_key = multipart_upload_key(upload_id)
        session = await self.cache.get(session_key)
        if not isinstance(session, dict):
            raise UploadSessionNotFoundException()

        if session.get("author_id") != str(current_user.id):
            raise UploadSessionForbiddenException()

        if session.get("camera_id") != str(camera_uuid):
            raise MultipartUploadException("Сессия загрузки относится к другой камере")

        total_parts = int(session["total_parts"])
        part_numbers = [part.part_number for part in parts]
        if len(part_numbers) != len(set(part_numbers)):
            raise MultipartUploadException("Обнаружены дублирующиеся номера частей")

        expected_parts = set(range(1, total_parts + 1))
        if set(part_numbers) != expected_parts:
            raise MultipartUploadException(
                f"Ожидаются части с номерами от 1 до {total_parts}"
            )

        part_tuples: list[tuple[int, str]] = []
        for part in parts:
            cleaned_etag = part.etag.strip().strip('"')
            if not cleaned_etag:
                raise MultipartUploadException(
                    f"Пустой ETag для части {part.part_number}"
                )
            part_tuples.append((part.part_number, cleaned_etag))

        camera_row = await self.camera_repository.get_camera_with_count(
            camera_uuid,
            include_archived=False,
        )
        if camera_row is None:
            raise CameraNotFoundException(camera_uuid)
        camera, _ = camera_row

        bucket = str(session["bucket"])
        object_key = str(session["object_key"])
        original_name = str(session["filename"])
        sanitized = str(session.get("sanitized_filename") or sanitize_filename(original_name))

        try:
            await asyncio.to_thread(
                self.minio_service.complete_multipart_upload,
                bucket,
                object_key,
                upload_id,
                part_tuples,
            )
        except S3Error as exc:
            raise MultipartUploadException(
                f"Не удалось завершить составную загрузку: {exc.message or exc.code}"
            ) from exc

        actual_size = await asyncio.to_thread(
            self.minio_service.stat_object_size,
            bucket,
            object_key,
        )
        if actual_size <= 0 or actual_size > settings.MAX_VIDEO_SIZE_BYTES:
            try:
                await asyncio.to_thread(
                    self.minio_service.delete_file,
                    bucket,
                    object_key,
                )
            except Exception as cleanup_exc:
                logger.warning(
                    "Failed to delete invalid multipart object %s/%s: %s",
                    bucket,
                    object_key,
                    cleanup_exc,
                )
            await self.cache.delete(session_key)
            raise MultipartUploadException(
                f"Недопустимый размер загруженного файла ({actual_size} байт)"
            )

        if hasattr(self.cache, "get_del"):
            consumed = await self.cache.get_del(session_key)
            if consumed is None:
                raise UploadSessionNotFoundException()
        else:
            await self.cache.delete(session_key)

        try:
            video = await self.video_repository.create(
                name="video_0_tmp",
                original_filename=original_name,
                camera_id=camera_uuid,
                author_id=current_user.id,
                tracing_status=TracingStatus.QUEUED,
                file_key=object_key,
                size_bytes=actual_size,
            )
            video.name = f"video_{video.id}_{sanitized}"
            await self.video_repository.session.flush()
            await self.video_repository.commit()
            await self.video_repository.session.refresh(video)
        except Exception:
            await self.video_repository.session.rollback()
            try:
                await asyncio.to_thread(
                    self.minio_service.delete_file,
                    bucket,
                    object_key,
                )
            except Exception as cleanup_exc:
                logger.warning(
                    "Failed to delete orphan multipart object %s/%s: %s",
                    bucket,
                    object_key,
                    cleanup_exc,
                )
            raise

        queue_positions = await self.video_repository.get_queue_positions_for_authors(
            {current_user.id}
        )
        q_pos = queue_positions.get(video.id)

        feature = await self.geojson_cache.update_camera_feature(camera_uuid)
        await self._publish_camera_updated(camera, feature, fallback_count=1)
        await self.events_service.publish(
            "video.updated",
            VideoMapper.to_event_dict(video, camera, current_user, q_pos),
        )

        try:
            process_next_user_video.delay(str(current_user.id))
        except Exception:
            logger.exception(
                "Failed to enqueue process_next_user_video for author %s",
                current_user.id,
            )

        return VideoMapper.to_accepted_item(video, q_pos)

    async def abort_multipart_upload(
        self,
        camera_uuid: uuid.UUID,
        upload_id: str,
        current_user: User,
    ) -> None:
        session_key = multipart_upload_key(upload_id)
        session = await self.cache.get(session_key)
        if not isinstance(session, dict):
            return

        if session.get("author_id") != str(current_user.id):
            raise UploadSessionForbiddenException()

        if session.get("camera_id") != str(camera_uuid):
            raise MultipartUploadException("Сессия загрузки относится к другой камере")

        bucket = str(session["bucket"])
        object_key = str(session["object_key"])
        await asyncio.to_thread(
            self.minio_service.abort_multipart_upload,
            bucket,
            object_key,
            upload_id,
        )
        await self.cache.delete(session_key)

    async def upload_videos(
        self,
        camera_uuid: uuid.UUID,
        files: list[UploadFile],
        current_user: User,
    ) -> VideoUploadResponse:
        camera_row = await self.camera_repository.get_camera_with_count(
            camera_uuid,
            include_archived=False,
        )
        if camera_row is None:
            raise CameraNotFoundException(camera_uuid)
        camera, _ = camera_row

        minio_settings = get_minio_settings()
        accepted_videos: list[Video] = []
        rejected: list[RejectedFileItem] = []

        for upload_file in files:
            raw_filename = upload_file.filename or "video.mp4"
            if not raw_filename.lower().endswith(".mp4"):
                rejected.append(
                    RejectedFileItem(
                        filename=raw_filename,
                        reason="Поддерживаются только файлы с расширением .mp4",
                    )
                )
                continue

            tmp_path: str | None = None
            try:
                tmp_path, size_bytes = await save_upload_to_temp(
                    upload_file,
                    settings.MAX_VIDEO_SIZE_BYTES,
                    settings.UPLOAD_TMP_DIR,
                )
                await asyncio.to_thread(
                    validate_mp4_file,
                    tmp_path,
                    raw_filename,
                    settings.FFPROBE_TIMEOUT_SEC,
                )

                sanitized = sanitize_filename(raw_filename)
                original_name = (
                    os.path.basename(raw_filename.replace("\\", "/")) or sanitized
                )
                video = await self.video_repository.create(
                    name="video_0_tmp",
                    original_filename=original_name,
                    camera_id=camera_uuid,
                    author_id=current_user.id,
                    tracing_status=TracingStatus.QUEUED,
                    file_key="pending",
                    size_bytes=size_bytes,
                )
                video.name = f"video_{video.id}_{sanitized}"
                video.file_key = f"videos/{camera_uuid}/{video.id}.mp4"
                await self.video_repository.session.flush()

                try:
                    await asyncio.to_thread(
                        self.minio_service.upload_file,
                        minio_settings.MINIO_BUCKET_VIDEOS,
                        video.file_key,
                        tmp_path,
                        "video/mp4",
                    )
                except Exception:
                    await self.video_repository.session.rollback()
                    raise

                await self.video_repository.commit()
                await self.video_repository.session.refresh(video)
                accepted_videos.append(video)
            except VideoValidationError as exc:
                rejected.append(
                    RejectedFileItem(filename=raw_filename, reason=str(exc))
                )
            finally:
                if tmp_path is not None:
                    cleanup_temp_file(tmp_path)

        accepted_items = []
        if accepted_videos:
            queue_positions = (
                await self.video_repository.get_queue_positions_for_authors(
                    {current_user.id}
                )
            )
            feature = await self.geojson_cache.update_camera_feature(camera_uuid)
            await self._publish_camera_updated(
                camera,
                feature,
                fallback_count=len(accepted_videos),
            )

            for video in accepted_videos:
                q_pos = queue_positions.get(video.id)
                accepted_items.append(VideoMapper.to_accepted_item(video, q_pos))
                await self.events_service.publish(
                    "video.updated",
                    VideoMapper.to_event_dict(video, camera, current_user, q_pos),
                )

            try:
                process_next_user_video.delay(str(current_user.id))
            except Exception:
                logger.exception(
                    "Failed to enqueue process_next_user_video for author %s",
                    current_user.id,
                )

        return VideoUploadResponse(accepted=accepted_items, rejected=rejected)

    async def list_videos(
        self,
        current_user: User,
        camera_uuid: uuid.UUID | None = None,
        q: str | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
        duration_from: float | None = None,
        duration_to: float | None = None,
        time_of_day: list[TimeOfDay] | None = None,
        tracing_status: list[TracingStatus] | None = None,
        author_ids: list[uuid.UUID] | None = None,
        author_search: str | None = None,
        sort: str = "uploaded_at_desc",
        offset: int = 0,
        limit: int = 50,
    ) -> VideoListResponse:
        rows, total = await self.video_repository.list_videos(
            camera_uuid=camera_uuid,
            q=q,
            date_from=date_from,
            date_to=date_to,
            duration_from=duration_from,
            duration_to=duration_to,
            time_of_day=time_of_day,
            tracing_status=tracing_status,
            author_ids=author_ids,
            author_search=author_search,
            sort=sort,
            offset=offset,
            limit=limit,
            tz_name=settings.APP_TIMEZONE,
        )

        queued_author_ids = {
            video.author_id
            for video, _, _ in rows
            if video.tracing_status == TracingStatus.QUEUED
        }
        queue_positions = await self.video_repository.get_queue_positions_for_authors(
            queued_author_ids
        )

        items = [
            VideoMapper.to_list_item(
                video=video,
                camera=camera,
                user=user,
                current_user_id=current_user.id,
                queue_pos=queue_positions.get(video.id),
            )
            for video, camera, user in rows
        ]
        return VideoListResponse(
            items=items,
            total=total,
            offset=offset,
            limit=limit,
        )

    async def get_filter_options(self) -> VideoFiltersResponse:
        authors = await self.video_repository.get_upload_authors()
        return VideoFiltersResponse(
            authors=[VideoMapper.to_author_ref(author) for author in authors]
        )

    async def get_video(
        self,
        video_id: int,
        current_user: User,
    ) -> VideoDetailResponse:
        row = await self.video_repository.get_with_relations(video_id)
        if row is None:
            raise VideoNotFoundException(video_id)

        video, camera, user = row
        queue_pos = None
        if video.tracing_status == TracingStatus.QUEUED:
            queue_pos = await self.video_repository.get_queue_position(
                video.id,
                video.author_id,
            )

        frame_url = None
        if video.frame_key:
            minio_settings = get_minio_settings()
            frame_url = await asyncio.to_thread(
                self.minio_service.get_presigned_get_url,
                minio_settings.MINIO_BUCKET_FRAMES,
                video.frame_key,
                _PRESIGNED_URL_TTL_SEC,
            )

        return VideoMapper.to_detail(
            video=video,
            camera=camera,
            user=user,
            current_user_id=current_user.id,
            frame_url=frame_url,
            queue_pos=queue_pos,
        )

    async def get_download_url(self, video_id: int) -> VideoDownloadResponse:
        row = await self.video_repository.get_with_relations(video_id)
        if row is None:
            raise VideoNotFoundException(video_id)

        video = row[0]
        minio_settings = get_minio_settings()
        response_headers = {
            "response-content-disposition": _build_content_disposition(
                video.original_filename
            )
        }
        url = await asyncio.to_thread(
            self.minio_service.get_presigned_get_url,
            minio_settings.MINIO_BUCKET_VIDEOS,
            video.file_key,
            _PRESIGNED_URL_TTL_SEC,
            response_headers,
        )
        return VideoDownloadResponse(
            url=url,
            expires_in=_PRESIGNED_URL_TTL_SEC,
            filename=video.original_filename,
        )

    async def delete_video(self, video_id: int, current_user: User) -> None:
        row = await self.video_repository.get_with_relations(video_id)
        if row is None:
            raise VideoNotFoundException(video_id)

        video, camera, _ = row
        if video.author_id != current_user.id:
            raise VideoDeleteForbiddenException()

        camera_id = camera.id
        camera_code = camera.camera_id
        file_key = video.file_key
        frame_key = video.frame_key

        await self.video_repository.delete(video_id)
        await self.video_repository.commit()

        minio_settings = get_minio_settings()
        if file_key:
            try:
                await asyncio.to_thread(
                    self.minio_service.delete_file,
                    minio_settings.MINIO_BUCKET_VIDEOS,
                    file_key,
                )
            except Exception as exc:
                logger.warning(
                    "Failed to delete video object %s/%s: %s",
                    minio_settings.MINIO_BUCKET_VIDEOS,
                    file_key,
                    exc,
                )

        if frame_key:
            try:
                await asyncio.to_thread(
                    self.minio_service.delete_file,
                    minio_settings.MINIO_BUCKET_FRAMES,
                    frame_key,
                )
            except Exception as exc:
                logger.warning(
                    "Failed to delete frame object %s/%s: %s",
                    minio_settings.MINIO_BUCKET_FRAMES,
                    frame_key,
                    exc,
                )

        feature = await self.geojson_cache.update_camera_feature(camera_id)
        await self.events_service.publish(
            "video.deleted",
            {"id": video_id, "camera_id": str(camera_id)},
        )
        if feature is not None:
            props = feature["properties"]
            camera_payload = {
                "id": props["id"],
                "camera_id": props["camera_id"],
                "has_video": props["has_video"],
                "videos_count": props["videos_count"],
            }
        else:
            camera_payload = {
                "id": str(camera_id),
                "camera_id": camera_code,
                "has_video": False,
                "videos_count": 0,
            }
        await self.events_service.publish("camera.updated", camera_payload)
