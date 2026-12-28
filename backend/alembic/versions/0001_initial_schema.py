"""Initial database schema: users, cameras, videos, analyses.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-28 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0001_initial_schema"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Create extensions, enum types, tables, constraints, and indexes."""
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto;")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm;")

    bind = op.get_bind()

    time_of_day_enum = postgresql.ENUM(
        "morning",
        "day",
        "evening",
        "night",
        name="time_of_day_enum",
        create_type=True,
    )
    tracing_status_enum = postgresql.ENUM(
        "queued",
        "run",
        "done",
        "error",
        name="tracing_status_enum",
        create_type=True,
    )
    analysis_type_enum = postgresql.ENUM(
        "traffic",
        "speed",
        name="analysis_type_enum",
        create_type=True,
    )
    analysis_status_enum = postgresql.ENUM(
        "queued",
        "run",
        "done",
        "error",
        name="analysis_status_enum",
        create_type=True,
    )

    time_of_day_enum.create(bind, checkfirst=True)
    tracing_status_enum.create(bind, checkfirst=True)
    analysis_type_enum.create(bind, checkfirst=True)
    analysis_status_enum.create(bind, checkfirst=True)

    op.create_table(
        "users",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("full_name", sa.Text(), nullable=False),
        sa.Column("organization", sa.Text(), nullable=True),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email"),
    )

    op.create_table(
        "cameras",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            server_default=sa.text("gen_random_uuid()"),
            nullable=False,
        ),
        sa.Column("camera_id", sa.Text(), nullable=False),
        sa.Column("camera_name", sa.Text(), nullable=False),
        sa.Column("camera_class_cd", sa.Integer(), nullable=False),
        sa.Column("camera_class", sa.Text(), nullable=False),
        sa.Column("camera_type_cd", sa.Integer(), nullable=False),
        sa.Column("camera_type", sa.Text(), nullable=False),
        sa.Column("model", sa.Text(), nullable=False),
        sa.Column("serial_number", sa.Text(), nullable=False),
        sa.Column("camera_place_cd", sa.Integer(), nullable=False),
        sa.Column("camera_place", sa.Text(), nullable=False),
        sa.Column("latitude", sa.Double(), nullable=False),
        sa.Column("longitude", sa.Double(), nullable=False),
        sa.Column("azimuth", sa.Integer(), nullable=False),
        sa.Column(
            "is_archived",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
        sa.Column(
            "process_dttm",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "latitude BETWEEN -90 AND 90",
            name="ck_cameras_latitude_range",
        ),
        sa.CheckConstraint(
            "longitude BETWEEN -180 AND 180",
            name="ck_cameras_longitude_range",
        ),
        sa.CheckConstraint(
            "azimuth BETWEEN 0 AND 359",
            name="ck_cameras_azimuth_range",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("camera_id"),
    )
    op.create_index(
        "ix_cameras_camera_name_fts",
        "cameras",
        [sa.text("to_tsvector('russian', camera_name)")],
        unique=False,
        postgresql_using="gin",
    )
    op.create_index("ix_cameras_model", "cameras", ["model"], unique=False)
    op.create_index(
        "ix_cameras_camera_type_cd", "cameras", ["camera_type_cd"], unique=False
    )
    op.create_index(
        "ix_cameras_camera_class_cd", "cameras", ["camera_class_cd"], unique=False
    )
    op.create_index(
        "ix_cameras_camera_place_cd", "cameras", ["camera_place_cd"], unique=False
    )
    op.create_index("ix_cameras_is_archived", "cameras", ["is_archived"], unique=False)

    op.create_table(
        "videos",
        sa.Column(
            "id",
            sa.BigInteger(),
            sa.Identity(always=False, start=1),
            nullable=False,
        ),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("original_filename", sa.Text(), nullable=False),
        sa.Column("camera_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("author_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("duration_sec", sa.Double(), nullable=True),
        sa.Column("width", sa.Integer(), nullable=True),
        sa.Column("height", sa.Integer(), nullable=True),
        sa.Column("fps", sa.Double(), nullable=True),
        sa.Column(
            "time_of_day",
            postgresql.ENUM(
                "morning",
                "day",
                "evening",
                "night",
                name="time_of_day_enum",
                create_type=False,
            ),
            nullable=True,
        ),
        sa.Column(
            "tracing_status",
            postgresql.ENUM(
                "queued",
                "run",
                "done",
                "error",
                name="tracing_status_enum",
                create_type=False,
            ),
            server_default=sa.text("'queued'::tracing_status_enum"),
            nullable=False,
        ),
        sa.Column("tracing_error", sa.Text(), nullable=True),
        sa.Column(
            "counter",
            sa.Integer(),
            server_default=sa.text("0"),
            nullable=False,
        ),
        sa.Column("file_key", sa.Text(), nullable=False),
        sa.Column("frame_key", sa.Text(), nullable=True),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False),
        sa.Column(
            "uploaded_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("processing_started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("processing_finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["camera_id"], ["cameras.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_videos_camera_uploaded_at",
        "videos",
        ["camera_id", sa.text("uploaded_at DESC")],
        unique=False,
    )
    op.create_index(
        "ix_videos_author_queue",
        "videos",
        [
            "author_id",
            "tracing_status",
            sa.text("uploaded_at ASC"),
            sa.text("id ASC"),
        ],
        unique=False,
    )
    op.create_index(
        "ix_videos_tracing_status", "videos", ["tracing_status"], unique=False
    )
    op.create_index("ix_videos_time_of_day", "videos", ["time_of_day"], unique=False)
    op.create_index(
        "ix_videos_uploaded_at_desc",
        "videos",
        [sa.text("uploaded_at DESC")],
        unique=False,
    )
    op.create_index("ix_videos_duration_sec", "videos", ["duration_sec"], unique=False)
    op.create_index(
        "ix_videos_name_trgm",
        "videos",
        ["name"],
        unique=False,
        postgresql_using="gin",
        postgresql_ops={"name": "gin_trgm_ops"},
    )

    op.create_table(
        "analyses",
        sa.Column(
            "id",
            sa.BigInteger(),
            sa.Identity(always=False, start=1),
            nullable=False,
        ),
        sa.Column("video_id", sa.BigInteger(), nullable=False),
        sa.Column(
            "type",
            postgresql.ENUM(
                "traffic",
                "speed",
                name="analysis_type_enum",
                create_type=False,
            ),
            nullable=False,
        ),
        sa.Column(
            "status",
            postgresql.ENUM(
                "queued",
                "run",
                "done",
                "error",
                name="analysis_status_enum",
                create_type=False,
            ),
            server_default=sa.text("'queued'::analysis_status_enum"),
            nullable=False,
        ),
        sa.Column("author_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("result", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["video_id"], ["videos.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_analyses_video_created_at",
        "analyses",
        ["video_id", sa.text("created_at DESC")],
        unique=False,
    )
    op.create_index("ix_analyses_type", "analyses", ["type"], unique=False)
    op.create_index("ix_analyses_status", "analyses", ["status"], unique=False)
    op.create_index("ix_analyses_author_id", "analyses", ["author_id"], unique=False)
    op.create_index(
        "ix_analyses_created_at_desc",
        "analyses",
        [sa.text("created_at DESC")],
        unique=False,
    )


def downgrade() -> None:
    """Drop tables and enum types."""
    op.drop_table("analyses")
    op.drop_table("videos")
    op.drop_table("cameras")
    op.drop_table("users")

    bind = op.get_bind()
    postgresql.ENUM(name="analysis_status_enum").drop(bind, checkfirst=True)
    postgresql.ENUM(name="analysis_type_enum").drop(bind, checkfirst=True)
    postgresql.ENUM(name="tracing_status_enum").drop(bind, checkfirst=True)
    postgresql.ENUM(name="time_of_day_enum").drop(bind, checkfirst=True)
