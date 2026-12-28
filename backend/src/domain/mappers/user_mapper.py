from api.v1.schemas.auth import (
    MeResponse,
    RecentVideoCamera,
    RecentVideoItem,
    TokenPairResponse,
    UserResponse,
    UserShortResponse,
)
from data.models.camera import Camera
from data.models.user import User
from data.models.video import Video
from utils.formatting import format_short_name


class UserMapper:
    @staticmethod
    def to_user_short(user: User) -> UserShortResponse:
        return UserShortResponse(
            id=user.id,
            full_name=user.full_name,
            short_name=format_short_name(user.full_name),
            email=user.email,
        )

    @staticmethod
    def to_user_response(user: User) -> UserResponse:
        return UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            short_name=format_short_name(user.full_name),
            organization=user.organization,
            created_at=user.created_at,
        )

    @staticmethod
    def to_recent_video_item(video: Video, camera: Camera) -> RecentVideoItem:
        return RecentVideoItem(
            id=video.id,
            name=video.name,
            camera=RecentVideoCamera(
                id=camera.id,
                camera_id=camera.camera_id,
                camera_name=camera.camera_name,
            ),
            tracing_status=video.tracing_status,
            time_of_day=video.time_of_day,
            duration_sec=video.duration_sec,
            counter=video.counter,
            size_bytes=video.size_bytes,
            uploaded_at=video.uploaded_at,
        )

    @staticmethod
    def to_me_response(
        user: User,
        recent_videos: list[tuple[Video, Camera]],
    ) -> MeResponse:
        return MeResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            short_name=format_short_name(user.full_name),
            organization=user.organization,
            created_at=user.created_at,
            recent_videos=[
                UserMapper.to_recent_video_item(video, camera)
                for video, camera in recent_videos
            ],
        )

    @staticmethod
    def to_token_pair(
        access_token: str,
        refresh_token: str,
        expires_in: int,
    ) -> TokenPairResponse:
        return TokenPairResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            expires_in=expires_in,
        )
