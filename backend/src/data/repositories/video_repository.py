import uuid
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from data.models.camera import Camera
from data.models.user import User
from data.models.video import TimeOfDay, TracingStatus, Video
from data.repositories.base_repository import BaseRepository


def _escape_like(value: str) -> str:
    """Escape LIKE wildcard characters (\\, %, _)."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class VideoRepository(BaseRepository[Video, int]):
    def __init__(self, session: AsyncSession):
        super().__init__(session, Video)

    async def get_with_relations(
        self,
        video_id: int,
    ) -> tuple[Video, Camera, User] | None:
        stmt = (
            select(Video, Camera, User)
            .join(Camera, Video.camera_id == Camera.id)
            .join(User, Video.author_id == User.id)
            .where(Video.id == video_id)
        )
        result = await self.session.execute(stmt)
        row = result.first()
        if row is None:
            return None
        return (row[0], row[1], row[2])

    async def get_queue_positions_for_authors(
        self,
        author_ids: set[uuid.UUID],
    ) -> dict[int, tuple[int, int]]:
        """Return {video_id: (position_1based, total_for_author)} for queued videos."""
        if not author_ids:
            return {}

        stmt = select(
            Video.id,
            func.row_number()
            .over(
                partition_by=Video.author_id,
                order_by=(Video.uploaded_at.asc(), Video.id.asc()),
            )
            .label("queue_position"),
            func.count()
            .over(partition_by=Video.author_id)
            .label("queue_total"),
        ).where(
            Video.tracing_status == TracingStatus.QUEUED,
            Video.author_id.in_(author_ids),
        )
        result = await self.session.execute(stmt)
        return {
            int(row.id): (int(row.queue_position), int(row.queue_total))
            for row in result.all()
        }

    async def get_queue_position(
        self,
        video_id: int,
        author_id: uuid.UUID,
    ) -> tuple[int, int] | None:
        positions = await self.get_queue_positions_for_authors({author_id})
        return positions.get(video_id)

    async def list_videos(
        self,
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
        tz_name: str = "Europe/Moscow",
    ) -> tuple[list[tuple[Video, Camera, User]], int]:
        conditions = []

        if camera_uuid is not None:
            conditions.append(Video.camera_id == camera_uuid)

        if q is not None:
            query_text = q.strip()
            if query_text:
                conditions.append(
                    Video.name.ilike(f"%{_escape_like(query_text)}%", escape="\\")
                )

        if date_from is not None or date_to is not None:
            tz = ZoneInfo(tz_name)
            if date_from is not None:
                start_dt = datetime.combine(date_from, time.min, tzinfo=tz)
                conditions.append(Video.uploaded_at >= start_dt)
            if date_to is not None:
                end_dt = datetime.combine(
                    date_to + timedelta(days=1),
                    time.min,
                    tzinfo=tz,
                )
                conditions.append(Video.uploaded_at < end_dt)

        if duration_from is not None:
            conditions.append(Video.duration_sec >= duration_from)
        if duration_to is not None:
            conditions.append(Video.duration_sec <= duration_to)

        if time_of_day:
            conditions.append(Video.time_of_day.in_(time_of_day))
        if tracing_status:
            conditions.append(Video.tracing_status.in_(tracing_status))

        if author_ids:
            conditions.append(Video.author_id.in_(author_ids))

        if author_search is not None:
            search_text = author_search.strip()
            if search_text:
                pattern = f"%{_escape_like(search_text)}%"
                conditions.append(
                    or_(
                        User.full_name.ilike(pattern, escape="\\"),
                        User.email.ilike(pattern, escape="\\"),
                    )
                )

        count_stmt = (
            select(func.count(Video.id))
            .select_from(Video)
            .join(Camera, Video.camera_id == Camera.id)
            .join(User, Video.author_id == User.id)
        )
        if conditions:
            count_stmt = count_stmt.where(*conditions)
        total = int((await self.session.execute(count_stmt)).scalar_one())

        order_clauses = (
            (Video.uploaded_at.asc(), Video.id.asc())
            if sort == "uploaded_at_asc"
            else (Video.uploaded_at.desc(), Video.id.desc())
        )
        items_stmt = (
            select(Video, Camera, User)
            .join(Camera, Video.camera_id == Camera.id)
            .join(User, Video.author_id == User.id)
        )
        if conditions:
            items_stmt = items_stmt.where(*conditions)
        items_stmt = items_stmt.order_by(*order_clauses).offset(offset).limit(limit)

        result = await self.session.execute(items_stmt)
        rows = [(row[0], row[1], row[2]) for row in result.all()]
        return rows, total

    async def get_upload_authors(self) -> list[User]:
        stmt = (
            select(User)
            .join(Video, Video.author_id == User.id)
            .distinct()
            .order_by(User.full_name.asc(), User.email.asc())
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all())
