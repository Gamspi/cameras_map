import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict

from api.v1.schemas.common import PaginatedResponse
from data.models.analysis import AnalysisStatus, AnalysisType


class AnalysisCreateRequest(BaseModel):
    type: AnalysisType


class AnalysisAuthorRef(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    full_name: str
    short_name: str
    email: str


class AnalysisItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    video_id: int
    video_name: str
    type: AnalysisType
    status: AnalysisStatus
    author: AnalysisAuthorRef
    result: dict[str, Any] | None
    error: str | None
    created_at: datetime
    finished_at: datetime | None


class AnalysisListResponse(PaginatedResponse[AnalysisItem]):
    pass
