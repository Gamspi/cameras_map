import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from data.models.camera import Camera
from data.models.user import User
from data.models.video import Video
from data.repositories.base_repository import BaseRepository


class UserRepository(BaseRepository[User, uuid.UUID]):
    def __init__(self, session: AsyncSession):
        super().__init__(session, User)

    async def get_by_email(self, email: str) -> User | None:
        stmt = select(User).where(User.email == email)
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_recent_videos_by_author(
        self,
        author_id: uuid.UUID,
        limit: int = 10,
    ) -> list[tuple[Video, Camera]]:
        stmt = (
            select(Video, Camera)
            .join(Camera, Video.camera_id == Camera.id)
            .where(Video.author_id == author_id)
            .order_by(Video.uploaded_at.desc(), Video.id.desc())
            .limit(limit)
        )
        result = await self.session.execute(stmt)
        return [(row[0], row[1]) for row in result.all()]
