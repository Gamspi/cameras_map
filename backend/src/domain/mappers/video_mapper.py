import uuid
from typing import Any

from api.v1.schemas.videos import (
    AcceptedVideoItem,
    VideoAuthorRef,
    VideoCameraRef,
    VideoDetailResponse,
    VideoListItem,
)
from data.models.camera import Camera
from data.models.user import User
from data.models.video import Video
from utils.formatting import format_short_name


class VideoMapper:
    @staticmethod
    def to_camera_ref(camera: Camera) -> VideoCameraRef:
        return VideoCameraRef(
            id=camera.id,
            camera_id=camera.camera_id,
            camera_name=camera.camera_name,
            camera_place=camera.camera_place,
        )

    @staticmethod
    def to_author_ref(user: User) -> VideoAuthorRef:
        return VideoAuthorRef(
            id=user.id,
            full_name=user.full_name,
            short_name=format_short_name(user.full_name),
            email=user.email,
        )

    @staticmethod
    def to_list_item(
        video: Video,
        camera: Camera,
        user: User,
        current_user_id: uuid.UUID,
        queue_pos: tuple[int, int] | None = None,
    ) -> VideoListItem:
        q_pos, q_total = queue_pos if queue_pos is not None else (None, None)
        return VideoListItem(
            id=video.id,
            name=video.name,
            original_filename=video.original_filename,
            camera=VideoMapper.to_camera_ref(camera),
            author=VideoMapper.to_author_ref(user),
            duration_sec=video.duration_sec,
            width=video.width,
            height=video.height,
            fps=video.fps,
            time_of_day=video.time_of_day,
            tracing_status=video.tracing_status,
            tracing_error=video.tracing_error,
            queue_position=q_pos,
            queue_total=q_total,
            counter=video.counter,
            size_bytes=video.size_bytes,
            uploaded_at=video.uploaded_at,
            can_delete=(video.author_id == current_user_id),
        )

    @staticmethod
    def to_detail(
        video: Video,
        camera: Camera,
        user: User,
        current_user_id: uuid.UUID,
        frame_url: str | None = None,
        queue_pos: tuple[int, int] | None = None,
    ) -> VideoDetailResponse:
        q_pos, q_total = queue_pos if queue_pos is not None else (None, None)
        return VideoDetailResponse(
            id=video.id,
            name=video.name,
            original_filename=video.original_filename,
            camera=VideoMapper.to_camera_ref(camera),
            author=VideoMapper.to_author_ref(user),
            duration_sec=video.duration_sec,
            width=video.width,
            height=video.height,
            fps=video.fps,
            time_of_day=video.time_of_day,
            tracing_status=video.tracing_status,
            tracing_error=video.tracing_error,
            queue_position=q_pos,
            queue_total=q_total,
            counter=video.counter,
            size_bytes=video.size_bytes,
            uploaded_at=video.uploaded_at,
            can_delete=(video.author_id == current_user_id),
            frame_url=frame_url,
            processing_started_at=video.processing_started_at,
            processing_finished_at=video.processing_finished_at,
        )

    @staticmethod
    def to_accepted_item(
        video: Video,
        queue_pos: tuple[int, int] | None = None,
    ) -> AcceptedVideoItem:
        q_pos, q_total = queue_pos if queue_pos is not None else (None, None)
        return AcceptedVideoItem(
            id=video.id,
            name=video.name,
            camera_id=video.camera_id,
            tracing_status=video.tracing_status,
            queue_position=q_pos,
            queue_total=q_total,
            size_bytes=video.size_bytes,
            uploaded_at=video.uploaded_at,
        )

    @staticmethod
    def to_event_dict(
        video: Video,
        camera: Camera,
        user: User,
        queue_pos: tuple[int, int] | None = None,
    ) -> dict[str, Any]:
        q_pos, q_total = queue_pos if queue_pos is not None else (None, None)
        return {
            "id": video.id,
            "name": video.name,
            "original_filename": video.original_filename,
            "camera_id": str(camera.id),
            "camera_code": camera.camera_id,
            "author": VideoMapper.to_author_ref(user).model_dump(mode="json"),
            "duration_sec": video.duration_sec,
            "width": video.width,
            "height": video.height,
            "fps": video.fps,
            "time_of_day": video.time_of_day.value if video.time_of_day else None,
            "tracing_status": video.tracing_status.value,
            "tracing_error": video.tracing_error,
            "queue_position": q_pos,
            "queue_total": q_total,
            "counter": video.counter,
            "size_bytes": video.size_bytes,
            "uploaded_at": video.uploaded_at.isoformat() if video.uploaded_at else None,
            "processing_started_at": (
                video.processing_started_at.isoformat()
                if video.processing_started_at
                else None
            ),
            "processing_finished_at": (
                video.processing_finished_at.isoformat()
                if video.processing_finished_at
                else None
            ),
        }
