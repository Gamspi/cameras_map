import uuid

from api.v1.schemas.cameras import (
    CameraDetailResponse,
    CameraFiltersResponse,
    CameraListResponse,
)
from data.repositories.camera_repository import CameraRepository
from domain.exceptions.camera_exceptions import CameraNotFoundException
from domain.mappers.camera_mapper import CameraMapper
from domain.services.geojson_cache_service import GeoJSONCacheService, parse_bbox


class CameraService:
    def __init__(
        self,
        camera_repository: CameraRepository,
        geojson_cache: GeoJSONCacheService,
    ):
        self.camera_repository = camera_repository
        self.geojson_cache = geojson_cache

    async def get_geojson(self, bbox: str | None = None) -> dict:
        parsed_bbox = parse_bbox(bbox) if bbox is not None else None
        return await self.geojson_cache.get_feature_collection(bbox=parsed_bbox)

    async def list_cameras(
        self,
        q: str | None = None,
        videos_from: int | None = None,
        videos_to: int | None = None,
        models: list[str] | None = None,
        type_cds: list[int] | None = None,
        class_cds: list[int] | None = None,
        group_by_place: bool = False,
        offset: int = 0,
        limit: int = 20,
    ) -> CameraListResponse:
        rows, total = await self.camera_repository.search_cameras(
            q=q,
            videos_from=videos_from,
            videos_to=videos_to,
            models=models,
            type_cds=type_cds,
            class_cds=class_cds,
            offset=offset,
            limit=limit,
        )
        items = [CameraMapper.to_list_item(cam, count) for cam, count in rows]
        groups = CameraMapper.to_groups(items) if group_by_place else None
        return CameraListResponse(
            items=items,
            total=total,
            offset=offset,
            limit=limit,
            groups=groups,
        )

    async def get_camera(self, camera_uuid: uuid.UUID) -> CameraDetailResponse:
        row = await self.camera_repository.get_camera_with_count(
            camera_uuid,
            include_archived=False,
        )
        if row is None:
            raise CameraNotFoundException(camera_uuid)
        camera, videos_count = row
        return CameraMapper.to_detail(camera, videos_count)

    async def get_filter_options(self) -> CameraFiltersResponse:
        models, types, classes = await self.camera_repository.get_filter_options()
        return CameraMapper.to_filter_options(models, types, classes)
