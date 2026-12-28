import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from data.models.camera import Camera
from data.models.video import Video
from data.repositories.base_repository import BaseRepository


def _escape_like(value: str) -> str:
    """Escape LIKE wildcard characters (\\, %, _)."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class CameraRepository(BaseRepository[Camera, uuid.UUID]):
    def __init__(self, session: AsyncSession):
        super().__init__(session, Camera)

    @staticmethod
    def _video_counts_subquery():
        return (
            select(
                Video.camera_id,
                func.count(Video.id).label("videos_count"),
            )
            .group_by(Video.camera_id)
            .subquery()
        )

    async def get_non_archived_with_counts(self) -> list[tuple[Camera, int]]:
        counts_subq = self._video_counts_subquery()
        stmt = (
            select(
                Camera,
                func.coalesce(counts_subq.c.videos_count, 0).label("videos_count"),
            )
            .outerjoin(counts_subq, Camera.id == counts_subq.c.camera_id)
            .where(Camera.is_archived.is_(False))
            .order_by(Camera.camera_place_cd.asc(), Camera.camera_id.asc())
        )
        result = await self.session.execute(stmt)
        return [(row[0], int(row[1])) for row in result.all()]

    async def get_camera_with_count(
        self,
        camera_uuid: uuid.UUID,
        include_archived: bool = False,
    ) -> tuple[Camera, int] | None:
        counts_subq = self._video_counts_subquery()
        stmt = (
            select(
                Camera,
                func.coalesce(counts_subq.c.videos_count, 0).label("videos_count"),
            )
            .outerjoin(counts_subq, Camera.id == counts_subq.c.camera_id)
            .where(Camera.id == camera_uuid)
        )
        if not include_archived:
            stmt = stmt.where(Camera.is_archived.is_(False))

        result = await self.session.execute(stmt)
        row = result.first()
        if row is None:
            return None
        return (row[0], int(row[1]))

    async def search_cameras(
        self,
        q: str | None = None,
        videos_from: int | None = None,
        videos_to: int | None = None,
        models: list[str] | None = None,
        type_cds: list[int] | None = None,
        class_cds: list[int] | None = None,
        offset: int = 0,
        limit: int = 20,
    ) -> tuple[list[tuple[Camera, int]], int]:
        counts_subq = self._video_counts_subquery()
        videos_count_expr = func.coalesce(counts_subq.c.videos_count, 0)

        conditions = [Camera.is_archived.is_(False)]

        if q is not None:
            query_text = q.strip()
            if query_text:
                pattern = f"%{_escape_like(query_text)}%"
                conditions.append(
                    or_(
                        func.to_tsvector("russian", Camera.camera_name).op("@@")(
                            func.plainto_tsquery("russian", query_text)
                        ),
                        Camera.camera_id.ilike(pattern, escape="\\"),
                        Camera.camera_place.ilike(pattern, escape="\\"),
                    )
                )

        if videos_from is not None:
            conditions.append(videos_count_expr >= videos_from)
        if videos_to is not None:
            conditions.append(videos_count_expr <= videos_to)
        if models:
            conditions.append(Camera.model.in_(models))
        if type_cds:
            conditions.append(Camera.camera_type_cd.in_(type_cds))
        if class_cds:
            conditions.append(Camera.camera_class_cd.in_(class_cds))

        count_stmt = (
            select(func.count(Camera.id))
            .select_from(Camera)
            .outerjoin(counts_subq, Camera.id == counts_subq.c.camera_id)
            .where(*conditions)
        )
        total = int((await self.session.execute(count_stmt)).scalar_one())

        items_stmt = (
            select(
                Camera,
                videos_count_expr.label("videos_count"),
            )
            .outerjoin(counts_subq, Camera.id == counts_subq.c.camera_id)
            .where(*conditions)
            .order_by(Camera.camera_place_cd.asc(), Camera.camera_id.asc())
            .offset(offset)
            .limit(limit)
        )
        result = await self.session.execute(items_stmt)
        items = [(row[0], int(row[1])) for row in result.all()]
        return items, total

    async def get_filter_options(
        self,
    ) -> tuple[list[str], list[tuple[int, str]], list[tuple[int, str]]]:
        models_stmt = (
            select(Camera.model)
            .where(Camera.is_archived.is_(False))
            .distinct()
            .order_by(Camera.model.asc())
        )
        types_stmt = (
            select(Camera.camera_type_cd, Camera.camera_type)
            .where(Camera.is_archived.is_(False))
            .distinct()
            .order_by(Camera.camera_type_cd.asc())
        )
        classes_stmt = (
            select(Camera.camera_class_cd, Camera.camera_class)
            .where(Camera.is_archived.is_(False))
            .distinct()
            .order_by(Camera.camera_class_cd.asc())
        )

        models = list((await self.session.execute(models_stmt)).scalars().all())
        types = [
            (int(row[0]), str(row[1]))
            for row in (await self.session.execute(types_stmt)).all()
        ]
        classes = [
            (int(row[0]), str(row[1]))
            for row in (await self.session.execute(classes_stmt)).all()
        ]
        return models, types, classes
