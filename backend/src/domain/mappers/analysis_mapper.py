import uuid
from typing import Any

from api.v1.schemas.analyses import AnalysisAuthorRef, AnalysisItem
from data.models.analysis import Analysis
from data.models.user import User
from data.models.video import Video
from utils.formatting import format_short_name


class AnalysisMapper:
    @staticmethod
    def to_author_ref(user: User) -> AnalysisAuthorRef:
        return AnalysisAuthorRef(
            id=user.id,
            full_name=user.full_name,
            short_name=format_short_name(user.full_name),
            email=user.email,
        )

    @staticmethod
    def to_item(analysis: Analysis, video: Video, user: User) -> AnalysisItem:
        return AnalysisItem(
            id=analysis.id,
            video_id=analysis.video_id,
            video_name=video.name,
            type=analysis.type,
            status=analysis.status,
            author=AnalysisMapper.to_author_ref(user),
            result=analysis.result,
            error=analysis.error,
            created_at=analysis.created_at,
            finished_at=analysis.finished_at,
        )

    @staticmethod
    def to_event_dict(
        analysis: Analysis,
        camera_id: uuid.UUID,
    ) -> dict[str, Any]:
        return {
            "id": analysis.id,
            "video_id": analysis.video_id,
            "camera_id": str(camera_id),
            "type": analysis.type.value,
            "status": analysis.status.value,
            "result": analysis.result,
            "error": analysis.error,
            "finished_at": (
                analysis.finished_at.isoformat() if analysis.finished_at else None
            ),
        }
