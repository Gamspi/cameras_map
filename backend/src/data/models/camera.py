import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Double,
    Index,
    Integer,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from core.database import Base


class Camera(Base):
    __tablename__ = "cameras"
    __table_args__ = (
        CheckConstraint(
            "latitude BETWEEN -90 AND 90",
            name="ck_cameras_latitude_range",
        ),
        CheckConstraint(
            "longitude BETWEEN -180 AND 180",
            name="ck_cameras_longitude_range",
        ),
        CheckConstraint(
            "azimuth BETWEEN 0 AND 359",
            name="ck_cameras_azimuth_range",
        ),
        Index(
            "ix_cameras_camera_name_fts",
            text("to_tsvector('russian', camera_name)"),
            postgresql_using="gin",
        ),
        Index("ix_cameras_model", "model"),
        Index("ix_cameras_camera_type_cd", "camera_type_cd"),
        Index("ix_cameras_camera_class_cd", "camera_class_cd"),
        Index("ix_cameras_camera_place_cd", "camera_place_cd"),
        Index("ix_cameras_is_archived", "is_archived"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )
    camera_id: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    camera_name: Mapped[str] = mapped_column(Text, nullable=False)
    camera_class_cd: Mapped[int] = mapped_column(Integer, nullable=False)
    camera_class: Mapped[str] = mapped_column(Text, nullable=False)
    camera_type_cd: Mapped[int] = mapped_column(Integer, nullable=False)
    camera_type: Mapped[str] = mapped_column(Text, nullable=False)
    model: Mapped[str] = mapped_column(Text, nullable=False)
    serial_number: Mapped[str] = mapped_column(Text, nullable=False)
    camera_place_cd: Mapped[int] = mapped_column(Integer, nullable=False)
    camera_place: Mapped[str] = mapped_column(Text, nullable=False)
    latitude: Mapped[float] = mapped_column(Double, nullable=False)
    longitude: Mapped[float] = mapped_column(Double, nullable=False)
    azimuth: Mapped[int] = mapped_column(Integer, nullable=False)
    is_archived: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("false"),
    )
    process_dttm: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
