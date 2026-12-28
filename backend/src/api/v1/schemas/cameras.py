import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel

from api.v1.schemas.common import PaginatedResponse


class GeoJSONPoint(BaseModel):
    type: Literal["Point"] = "Point"
    coordinates: list[float]


class GeoJSONCameraProperties(BaseModel):
    id: str
    camera_id: str
    camera_name: str
    camera_place_cd: int
    camera_place: str
    camera_type: str
    has_video: bool
    videos_count: int


class GeoJSONCameraFeature(BaseModel):
    type: Literal["Feature"] = "Feature"
    properties: GeoJSONCameraProperties
    geometry: GeoJSONPoint


class GeoJSONFeatureCollection(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[GeoJSONCameraFeature]


class CameraListItem(BaseModel):
    id: uuid.UUID
    camera_id: str
    camera_name: str
    camera_class_cd: int
    camera_class: str
    camera_type_cd: int
    camera_type: str
    model: str
    serial_number: str
    camera_place_cd: int
    camera_place: str
    latitude: float
    longitude: float
    azimuth: int
    videos_count: int
    has_video: bool


class CameraDetailResponse(CameraListItem):
    is_archived: bool
    process_dttm: datetime


class CameraGroupItem(BaseModel):
    camera_place_cd: int
    camera_place: str
    latitude: float
    longitude: float
    cameras_count: int
    videos_count: int
    has_video: bool
    cameras: list[CameraListItem]


class CameraListResponse(PaginatedResponse[CameraListItem]):
    groups: list[CameraGroupItem] | None = None


class FilterOptionItem(BaseModel):
    cd: int
    name: str


class CameraFiltersResponse(BaseModel):
    models: list[str]
    types: list[FilterOptionItem]
    classes: list[FilterOptionItem]
