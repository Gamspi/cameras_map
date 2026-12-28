import logging
import uuid
from datetime import date

from sqlalchemy import update

from api.v1.schemas.analyses import AnalysisItem, AnalysisListResponse
from core.config import settings
from data.models.analysis import AnalysisStatus, AnalysisType
from data.models.user import User
from data.models.video import TracingStatus, Video
from data.repositories.analysis_repository import AnalysisRepository
from data.repositories.camera_repository import CameraRepository
from data.repositories.video_repository import VideoRepository
from domain.exceptions.analysis_exceptions import TracingNotReadyException
from domain.exceptions.camera_exceptions import CameraNotFoundException
from domain.exceptions.video_exceptions import VideoNotFoundException
from domain.mappers.analysis_mapper import AnalysisMapper
from domain.mappers.video_mapper import VideoMapper
from domain.services.events_service import EventsService
from tasks.analyses import run_analysis_task

logger = logging.getLogger(__name__)


class AnalysisService:
    def __init__(
        self,
        analysis_repository: AnalysisRepository,
        video_repository: VideoRepository,
        camera_repository: CameraRepository,
        events_service: EventsService,
    ):
        self.analysis_repository = analysis_repository
        self.video_repository = video_repository
        self.camera_repository = camera_repository
        self.events_service = events_service

    async def create_analysis(
        self,
        video_id: int,
        analysis_type: AnalysisType,
        current_user: User,
    ) -> AnalysisItem:
        video_row = await self.video_repository.get_with_relations(video_id)
        if video_row is None:
            raise VideoNotFoundException(video_id)

        video, camera, video_author = video_row
        if video.tracing_status != TracingStatus.DONE:
            raise TracingNotReadyException()

        analysis = await self.analysis_repository.create(
            video_id=video_id,
            type=analysis_type,
            status=AnalysisStatus.QUEUED,
            author_id=current_user.id,
        )
        counter_stmt = (
            update(Video)
            .where(
                Video.id == video_id,
                Video.tracing_status == TracingStatus.DONE,
            )
            .values(counter=Video.counter + 1)
            .returning(Video.counter)
        )
        new_counter = (
            await self.analysis_repository.session.execute(counter_stmt)
        ).scalar_one_or_none()
        if new_counter is None:
            await self.analysis_repository.session.rollback()
            latest_video_row = await self.video_repository.get_with_relations(video_id)
            if latest_video_row is None:
                raise VideoNotFoundException(video_id)
            raise TracingNotReadyException()

        await self.analysis_repository.commit()
        await self.analysis_repository.session.refresh(analysis)
        video.counter = int(new_counter)

        await self.events_service.publish(
            "analysis.updated",
            AnalysisMapper.to_event_dict(analysis, camera_id=camera.id),
        )
        await self.events_service.publish(
            "video.updated",
            VideoMapper.to_event_dict(video, camera, video_author),
        )

        try:
            run_analysis_task.delay(analysis.id)
        except Exception:
            logger.exception(
                "Failed to enqueue run_analysis_task for analysis %s",
                analysis.id,
            )

        return AnalysisMapper.to_item(analysis, video, current_user)

    async def list_camera_analyses(
        self,
        camera_uuid: uuid.UUID,
        types: list[AnalysisType] | None = None,
        statuses: list[AnalysisStatus] | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
        author_ids: list[uuid.UUID] | None = None,
        video_id: int | None = None,
        offset: int = 0,
        limit: int = 50,
    ) -> AnalysisListResponse:
        camera_row = await self.camera_repository.get_camera_with_count(
            camera_uuid,
            include_archived=False,
        )
        if camera_row is None:
            raise CameraNotFoundException(camera_uuid)

        rows, total = await self.analysis_repository.list_by_camera(
            camera_uuid=camera_uuid,
            types=types,
            statuses=statuses,
            date_from=date_from,
            date_to=date_to,
            author_ids=author_ids,
            video_id=video_id,
            offset=offset,
            limit=limit,
            tz_name=settings.APP_TIMEZONE,
        )
        items = [
            AnalysisMapper.to_item(analysis, video, user)
            for analysis, video, user in rows
        ]
        return AnalysisListResponse(
            items=items,
            total=total,
            offset=offset,
            limit=limit,
        )
