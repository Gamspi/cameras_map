import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import (
    BigInteger,
    DateTime,
    Double,
    Enum,
    ForeignKey,
    Identity,
    Index,
    Integer,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from core.database import Base


class TimeOfDay(StrEnum):
    MORNING = "morning"
    DAY = "day"
    EVENING = "evening"
    NIGHT = "night"


class TracingStatus(StrEnum):
    QUEUED = "queued"
    RUN = "run"
    DONE = "done"
    ERROR = "error"


class Video(Base):
    __tablename__ = "videos"
    __table_args__ = (
        Index("ix_videos_camera_uploaded_at", "camera_id", text("uploaded_at DESC")),
        Index(
            "ix_videos_author_queue",
            "author_id",
            "tracing_status",
            text("uploaded_at ASC"),
            text("id ASC"),
        ),
        Index("ix_videos_tracing_status", "tracing_status"),
        Index("ix_videos_time_of_day", "time_of_day"),
        Index("ix_videos_uploaded_at_desc", text("uploaded_at DESC")),
        Index("ix_videos_duration_sec", "duration_sec"),
        Index(
            "ix_videos_name_trgm",
            "name",
            postgresql_using="gin",
            postgresql_ops={"name": "gin_trgm_ops"},
        ),
    )

    id: Mapped[int] = mapped_column(
        BigInteger,
        Identity(start=1, always=False),
        primary_key=True,
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    original_filename: Mapped[str] = mapped_column(Text, nullable=False)
    camera_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("cameras.id", ondelete="RESTRICT"),
        nullable=False,
    )
    author_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    duration_sec: Mapped[float | None] = mapped_column(Double, nullable=True)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    fps: Mapped[float | None] = mapped_column(Double, nullable=True)
    time_of_day: Mapped[TimeOfDay | None] = mapped_column(
        Enum(
            TimeOfDay,
            name="time_of_day_enum",
            values_callable=lambda obj: [e.value for e in obj],
        ),
        nullable=True,
    )
    tracing_status: Mapped[TracingStatus] = mapped_column(
        Enum(
            TracingStatus,
            name="tracing_status_enum",
            values_callable=lambda obj: [e.value for e in obj],
        ),
        nullable=False,
        server_default=text("'queued'::tracing_status_enum"),
    )
    tracing_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    counter: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        server_default=text("0"),
    )
    file_key: Mapped[str] = mapped_column(Text, nullable=False)
    frame_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    uploaded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    processing_started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
    processing_finished_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )
