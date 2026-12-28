import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from api.v1.schemas.common import PaginatedResponse
from data.models.video import TimeOfDay, TracingStatus


class VideoCameraRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    camera_id: str
    camera_name: str
    camera_place: str


class VideoAuthorRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    short_name: str
    email: str


class VideoListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    original_filename: str
    camera: VideoCameraRef
    author: VideoAuthorRef
    duration_sec: float | None
    width: int | None
    height: int | None
    fps: float | None
    time_of_day: TimeOfDay | None
    tracing_status: TracingStatus
    tracing_error: str | None
    queue_position: int | None
    queue_total: int | None
    counter: int
    size_bytes: int
    uploaded_at: datetime
    can_delete: bool


class VideoDetailResponse(VideoListItem):
    frame_url: str | None
    processing_started_at: datetime | None
    processing_finished_at: datetime | None


class VideoListResponse(PaginatedResponse[VideoListItem]):
    pass


class AcceptedVideoItem(BaseModel):
    id: int
    name: str
    camera_id: uuid.UUID
    tracing_status: TracingStatus
    queue_position: int | None
    queue_total: int | None
    size_bytes: int
    uploaded_at: datetime


class RejectedFileItem(BaseModel):
    filename: str
    reason: str


class VideoUploadResponse(BaseModel):
    accepted: list[AcceptedVideoItem]
    rejected: list[RejectedFileItem]


class VideoDownloadResponse(BaseModel):
    url: str
    expires_in: int
    filename: str


class VideoFiltersResponse(BaseModel):
    authors: list[VideoAuthorRef]
