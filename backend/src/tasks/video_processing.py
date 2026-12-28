import logging
import os
import random
import tempfile
import time
import uuid
from contextlib import AbstractContextManager
from datetime import datetime, timezone
from typing import Any, Callable

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from celery_app import celery_app
from core.config import get_minio_settings, settings
from core.database import get_sync_db
from data.models.video import TracingStatus, Video
from domain.services.events_service import publish_event_sync
from domain.services.media_service import (
    check_mp4_signature,
    cleanup_temp_file,
    detect_time_of_day,
    extract_first_frame,
    probe_video,
)
from storage.minio_service import get_minio_service
from tasks.async_resources import (
    acquire_user_video_lock,
    extend_user_video_lock,
    get_sync_redis,
    release_user_video_lock,
)

logger = logging.getLogger("tasks.video_processing")

VIDEO_LOCK_TTL_SEC = 600
FRAME_URL_EXPIRES_SEC = 3600

VideoProcessorFn = Callable[[int, uuid.UUID, uuid.UUID, str], Any]
SessionFactoryFn = Callable[[], AbstractContextManager[Session]]
DispatchFn = Callable[[str], Any]


def publish_author_queue_updates(session: Session, author_id: uuid.UUID) -> None:
    """Publish updated queue_position/queue_total events for an author's queued videos."""
    stmt = (
        select(Video.id, Video.camera_id)
        .where(
            Video.author_id == author_id,
            Video.tracing_status == TracingStatus.QUEUED,
        )
        .order_by(Video.uploaded_at.asc(), Video.id.asc())
    )
    rows = session.execute(stmt).all()
    total = len(rows)
    for position, (video_id, camera_id) in enumerate(rows, start=1):
        publish_event_sync(
            "video.updated",
            {
                "id": video_id,
                "camera_id": str(camera_id),
                "author_id": str(author_id),
                "tracing_status": TracingStatus.QUEUED.value,
                "queue_position": position,
                "queue_total": total,
            },
        )


def _create_temp_path(suffix: str) -> str:
    os.makedirs(settings.UPLOAD_TMP_DIR, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        dir=settings.UPLOAD_TMP_DIR,
        suffix=suffix,
        delete=False,
    ) as tmp:
        return tmp.name


def process_single_video(
    video_id: int,
    author_id: uuid.UUID,
    camera_id: uuid.UUID,
    file_key: str,
) -> None:
    """Download a video, extract metadata and first frame, simulate tracing, and update DB."""
    minio_settings = get_minio_settings()
    minio = get_minio_service()
    tmp_video_path: str | None = None
    tmp_frame_path: str | None = None
    frame_key: str | None = None
    uploaded_frame = False

    try:
        tmp_video_path = _create_temp_path(".mp4")
        tmp_frame_path = _create_temp_path(".jpg")

        minio.download_file(minio_settings.MINIO_BUCKET_VIDEOS, file_key, tmp_video_path)

        check_mp4_signature(tmp_video_path)
        probe = probe_video(tmp_video_path, timeout=settings.FFPROBE_TIMEOUT_SEC)
        extract_first_frame(
            tmp_video_path,
            tmp_frame_path,
            timeout=settings.FFMPEG_TIMEOUT_SEC,
        )
        time_of_day = detect_time_of_day(
            tmp_frame_path,
            probe.creation_time,
            tz_name=settings.APP_TIMEZONE,
        )

        frame_key = f"frames/{camera_id}/{video_id}.jpg"
        minio.upload_file(
            minio_settings.MINIO_BUCKET_FRAMES,
            frame_key,
            tmp_frame_path,
            content_type="image/jpeg",
        )
        uploaded_frame = True

        if settings.TRACING_SIM_MAX_SEC > 0:
            low = max(0.0, min(settings.TRACING_SIM_MIN_SEC, settings.TRACING_SIM_MAX_SEC))
            high = max(low, settings.TRACING_SIM_MAX_SEC)
            time.sleep(random.uniform(low, high))

        finished_at = datetime.now(timezone.utc)
        with get_sync_db() as session:
            stmt = (
                update(Video)
                .where(Video.id == video_id)
                .values(
                    duration_sec=probe.duration_sec,
                    width=probe.width,
                    height=probe.height,
                    fps=probe.fps,
                    time_of_day=time_of_day,
                    frame_key=frame_key,
                    tracing_status=TracingStatus.DONE,
                    tracing_error=None,
                    processing_finished_at=finished_at,
                )
            )
            result = session.execute(stmt)
            if result.rowcount == 0:
                session.rollback()
                logger.info(
                    "Video %s was deleted while processing; removing orphan frame %s",
                    video_id,
                    frame_key,
                )
                if uploaded_frame and frame_key:
                    minio.delete_file(minio_settings.MINIO_BUCKET_FRAMES, frame_key)
                return None
            session.commit()

        frame_url = minio.get_presigned_get_url(
            minio_settings.MINIO_BUCKET_FRAMES,
            frame_key,
            expires_seconds=FRAME_URL_EXPIRES_SEC,
        )
        publish_event_sync(
            "video.updated",
            {
                "id": video_id,
                "camera_id": str(camera_id),
                "author_id": str(author_id),
                "duration_sec": probe.duration_sec,
                "width": probe.width,
                "height": probe.height,
                "fps": probe.fps,
                "time_of_day": time_of_day.value,
                "frame_url": frame_url,
                "tracing_status": TracingStatus.DONE.value,
                "tracing_error": None,
                "queue_position": None,
                "queue_total": None,
                "processing_finished_at": finished_at.isoformat(),
            },
        )
    except Exception as exc:
        error_text = str(exc).strip() or exc.__class__.__name__
        logger.exception("Failed processing video %s: %s", video_id, error_text)

        if uploaded_frame and frame_key:
            try:
                minio.delete_file(minio_settings.MINIO_BUCKET_FRAMES, frame_key)
            except Exception as cleanup_exc:
                logger.warning(
                    "Failed to delete orphan frame %s for video %s: %s",
                    frame_key,
                    video_id,
                    cleanup_exc,
                )

        finished_at = datetime.now(timezone.utc)
        updated = False
        try:
            with get_sync_db() as session:
                stmt = (
                    update(Video)
                    .where(Video.id == video_id)
                    .values(
                        tracing_status=TracingStatus.ERROR,
                        tracing_error=error_text[:1000],
                        processing_finished_at=finished_at,
                    )
                )
                result = session.execute(stmt)
                if result.rowcount == 0:
                    session.rollback()
                    logger.info(
                        "Video %s was deleted before error status could be saved",
                        video_id,
                    )
                else:
                    session.commit()
                    updated = True
        except Exception as db_exc:
            logger.exception(
                "Failed to persist error status for video %s: %s", video_id, db_exc
            )

        if updated:
            publish_event_sync(
                "video.updated",
                {
                    "id": video_id,
                    "camera_id": str(camera_id),
                    "author_id": str(author_id),
                    "tracing_status": TracingStatus.ERROR.value,
                    "tracing_error": error_text[:1000],
                    "queue_position": None,
                    "queue_total": None,
                    "processing_finished_at": finished_at.isoformat(),
                },
            )
    finally:
        cleanup_temp_file(tmp_video_path)
        cleanup_temp_file(tmp_frame_path)


def drain_user_queue(
    author_id: str,
    redis_client: Any = None,
    processor: VideoProcessorFn | None = None,
    session_factory: SessionFactoryFn | None = None,
    dispatch_fn: DispatchFn | None = None,
) -> int:
    """Process all queued videos for a single author strictly in FIFO order."""
    author_uuid = uuid.UUID(str(author_id))
    author_key = str(author_uuid)
    client = redis_client if redis_client is not None else get_sync_redis()
    run_processor = processor if processor is not None else process_single_video
    make_session = session_factory if session_factory is not None else get_sync_db
    dispatch = (
        dispatch_fn
        if dispatch_fn is not None
        else lambda aid: process_next_user_video.delay(aid)
    )

    token = str(uuid.uuid4())
    if not acquire_user_video_lock(client, author_key, token, ttl_sec=VIDEO_LOCK_TTL_SEC):
        logger.debug("Video processing lock busy for author %s", author_key)
        return 0

    processed_count = 0
    try:
        while True:
            claimed: tuple[int, uuid.UUID, uuid.UUID, str, datetime] | None = None
            with make_session() as session:
                stmt = (
                    select(Video)
                    .where(
                        Video.author_id == author_uuid,
                        Video.tracing_status == TracingStatus.QUEUED,
                    )
                    .order_by(Video.uploaded_at.asc(), Video.id.asc())
                    .limit(1)
                    .with_for_update(skip_locked=True)
                )
                video = session.execute(stmt).scalar_one_or_none()
                if video is None:
                    break

                started_at = datetime.now(timezone.utc)
                upd = (
                    update(Video)
                    .where(
                        Video.id == video.id,
                        Video.tracing_status == TracingStatus.QUEUED,
                    )
                    .values(
                        tracing_status=TracingStatus.RUN,
                        processing_started_at=started_at,
                    )
                )
                result = session.execute(upd)
                if result.rowcount == 0:
                    session.rollback()
                    continue

                claimed = (
                    video.id,
                    video.author_id,
                    video.camera_id,
                    video.file_key,
                    started_at,
                )
                session.commit()

                publish_event_sync(
                    "video.updated",
                    {
                        "id": claimed[0],
                        "camera_id": str(claimed[2]),
                        "author_id": str(claimed[1]),
                        "tracing_status": TracingStatus.RUN.value,
                        "queue_position": None,
                        "queue_total": None,
                        "processing_started_at": started_at.isoformat(),
                    },
                )
                publish_author_queue_updates(session, author_uuid)

            if claimed is None:
                break

            if processed_count > 0 and hasattr(client, "eval"):
                extend_user_video_lock(
                    client,
                    author_key,
                    token,
                    ttl_sec=VIDEO_LOCK_TTL_SEC,
                )

            run_processor(claimed[0], claimed[1], claimed[2], claimed[3])
            processed_count += 1
    finally:
        release_user_video_lock(client, author_key, token)

        try:
            with make_session() as session:
                has_remaining = (
                    session.execute(
                        select(Video.id)
                        .where(
                            Video.author_id == author_uuid,
                            Video.tracing_status == TracingStatus.QUEUED,
                        )
                        .limit(1)
                    ).scalar_one_or_none()
                    is not None
                )
        except Exception as exc:
            logger.warning(
                "Double-check for queued videos failed for author %s: %s",
                author_key,
                exc,
            )
            has_remaining = False

        if has_remaining:
            logger.info(
                "Remaining queued videos detected for author %s after unlock; re-dispatching",
                author_key,
            )
            dispatch(author_key)

    return processed_count


@celery_app.task(name="tasks.video_processing.process_next_user_video")
def process_next_user_video(author_id: str) -> int:
    """Celery entrypoint for FIFO processing of a single user's video queue."""
    return drain_user_queue(author_id)
