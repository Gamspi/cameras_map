import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    BigInteger,
    DateTime,
    Enum,
    ForeignKey,
    Identity,
    Index,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from core.database import Base


class AnalysisType(StrEnum):
    TRAFFIC = "traffic"
    SPEED = "speed"


class AnalysisStatus(StrEnum):
    QUEUED = "queued"
    RUN = "run"
    DONE = "done"
    ERROR = "error"


class Analysis(Base):
    __tablename__ = "analyses"
    __table_args__ = (
        Index("ix_analyses_video_created_at", "video_id", text("created_at DESC")),
        Index("ix_analyses_type", "type"),
        Index("ix_analyses_status", "status"),
        Index("ix_analyses_author_id", "author_id"),
        Index("ix_analyses_created_at_desc", text("created_at DESC")),
    )

    id: Mapped[int] = mapped_column(
        BigInteger,
        Identity(start=1, always=False),
        primary_key=True,
    )
    video_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("videos.id", ondelete="CASCADE"),
        nullable=False,
    )
    type: Mapped[AnalysisType] = mapped_column(
        Enum(
            AnalysisType,
            name="analysis_type_enum",
            values_callable=lambda obj: [e.value for e in obj],
        ),
        nullable=False,
    )
    status: Mapped[AnalysisStatus] = mapped_column(
        Enum(
            AnalysisStatus,
            name="analysis_status_enum",
            values_callable=lambda obj: [e.value for e in obj],
        ),
        nullable=False,
        server_default=text("'queued'::analysis_status_enum"),
    )
    author_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    result: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
