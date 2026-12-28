import uuid
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from data.models.analysis import Analysis, AnalysisStatus, AnalysisType
from data.models.user import User
from data.models.video import Video
from data.repositories.base_repository import BaseRepository


class AnalysisRepository(BaseRepository[Analysis, int]):
    def __init__(self, session: AsyncSession):
        super().__init__(session, Analysis)

    async def list_by_camera(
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
        tz_name: str = "Europe/Moscow",
    ) -> tuple[list[tuple[Analysis, Video, User]], int]:
        conditions = [Video.camera_id == camera_uuid]

        if types:
            conditions.append(Analysis.type.in_(types))
        if statuses:
            conditions.append(Analysis.status.in_(statuses))
        if author_ids:
            conditions.append(Analysis.author_id.in_(author_ids))
        if video_id is not None:
            conditions.append(Analysis.video_id == video_id)

        if date_from is not None or date_to is not None:
            tz = ZoneInfo(tz_name)
            if date_from is not None:
                start_dt = datetime.combine(date_from, time.min, tzinfo=tz)
                conditions.append(Analysis.created_at >= start_dt)
            if date_to is not None:
                end_dt = datetime.combine(
                    date_to + timedelta(days=1),
                    time.min,
                    tzinfo=tz,
                )
                conditions.append(Analysis.created_at < end_dt)

        count_stmt = (
            select(func.count(Analysis.id))
            .select_from(Analysis)
            .join(Video, Analysis.video_id == Video.id)
            .join(User, Analysis.author_id == User.id)
            .where(*conditions)
        )
        total = int((await self.session.execute(count_stmt)).scalar_one())

        items_stmt = (
            select(Analysis, Video, User)
            .join(Video, Analysis.video_id == Video.id)
            .join(User, Analysis.author_id == User.id)
            .where(*conditions)
            .order_by(Analysis.created_at.desc(), Analysis.id.desc())
            .offset(offset)
            .limit(limit)
        )
        result = await self.session.execute(items_stmt)
        rows = [(row[0], row[1], row[2]) for row in result.all()]
        return rows, total
