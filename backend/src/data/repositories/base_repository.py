from typing import Type

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import InstrumentedAttribute
from sqlalchemy.sql.elements import UnaryExpression

from core.exceptions import ConflictException


class BaseRepository[T, I]:
    def __init__(self, session: AsyncSession, model: Type[T]):
        self.session = session
        self.model = model

    async def create(self, **kwargs) -> T:
        """Create a new record and flush."""
        obj = self.model(**kwargs)
        self.session.add(obj)
        await self.session.flush()
        return obj

    async def get_by_id(self, model_id: I) -> T | None:
        """Fetch a record by its primary key."""
        return await self.session.get(self.model, model_id)

    async def update(self, model_id: I, **kwargs) -> T | None:
        """Update fields on a record by primary key."""
        obj = await self.session.get(self.model, model_id)
        if not obj:
            return None

        for key, value in kwargs.items():
            setattr(obj, key, value)
        await self.session.flush()
        await self.session.refresh(obj)
        return obj

    async def delete(self, model_id: I) -> bool:
        """Delete a record by primary key."""
        obj = await self.session.get(self.model, model_id)
        if not obj:
            return False
        await self.session.delete(obj)
        await self.session.flush()
        return True

    async def get_all(
        self,
        limit: int = 100,
        offset: int = 0,
        order_by: InstrumentedAttribute | UnaryExpression | None = None,
    ) -> list[T]:
        """List records with pagination."""
        stmt = select(self.model)
        if order_by is not None:
            stmt = stmt.order_by(order_by)
        stmt = stmt.limit(limit).offset(offset)

        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def commit(self) -> None:
        """Commit the current transaction, mapping IntegrityError to ConflictException."""
        try:
            await self.session.commit()
        except IntegrityError as exc:
            await self.session.rollback()
            raise ConflictException() from exc
