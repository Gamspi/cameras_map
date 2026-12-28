import uuid

from fastapi import APIRouter, Query, status

from api.dependencies import CameraServiceDep, CurrentUserDep
from api.v1.schemas.cameras import (
    CameraDetailResponse,
    CameraFiltersResponse,
    CameraListResponse,
    GeoJSONFeatureCollection,
)
from api.v1.schemas.errors import error_responses

router = APIRouter(tags=["cameras"])


@router.get(
    "/cameras/geojson",
    response_model=GeoJSONFeatureCollection,
    status_code=status.HTTP_200_OK,
    responses=error_responses(
        {
            400: "Некорректный параметр bbox",
            401: "Требуется авторизация",
        }
    ),
)
async def get_cameras_geojson(
    current_user: CurrentUserDep,
    camera_service: CameraServiceDep,
    bbox: str | None = Query(None, description="minLon,minLat,maxLon,maxLat"),
) -> dict:
    return await camera_service.get_geojson(bbox=bbox)


@router.get(
    "/cameras",
    response_model=CameraListResponse,
    status_code=status.HTTP_200_OK,
    responses=error_responses({401: "Требуется авторизация"}),
)
async def list_cameras(
    current_user: CurrentUserDep,
    camera_service: CameraServiceDep,
    q: str | None = Query(None),
    videos_from: int | None = Query(None, ge=0),
    videos_to: int | None = Query(None, ge=0),
    model: list[str] | None = Query(None),
    camera_type_cd: list[int] | None = Query(None),
    camera_class_cd: list[int] | None = Query(None),
    group_by_place: bool = Query(False),
    offset: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
) -> CameraListResponse:
    return await camera_service.list_cameras(
        q=q,
        videos_from=videos_from,
        videos_to=videos_to,
        models=model,
        type_cds=camera_type_cd,
        class_cds=camera_class_cd,
        group_by_place=group_by_place,
        offset=offset,
        limit=limit,
    )


@router.get(
    "/cameras/{camera_id}",
    response_model=CameraDetailResponse,
    status_code=status.HTTP_200_OK,
    responses=error_responses(
        {
            401: "Требуется авторизация",
            404: "Камера не найдена",
        }
    ),
)
async def get_camera(
    camera_id: uuid.UUID,
    current_user: CurrentUserDep,
    camera_service: CameraServiceDep,
) -> CameraDetailResponse:
    return await camera_service.get_camera(camera_id)


@router.get(
    "/filters/cameras",
    response_model=CameraFiltersResponse,
    status_code=status.HTTP_200_OK,
    responses=error_responses({401: "Требуется авторизация"}),
)
async def get_camera_filters(
    current_user: CurrentUserDep,
    camera_service: CameraServiceDep,
) -> CameraFiltersResponse:
    return await camera_service.get_filter_options()
