import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, File, Query, Response, UploadFile, status

from api.dependencies import CurrentUserDep, VideoServiceDep
from api.v1.schemas.errors import error_responses
from api.v1.schemas.videos import (
    AcceptedVideoItem,
    MultipartAbortRequest,
    MultipartCompleteRequest,
    MultipartInitRequest,
    MultipartInitResponse,
    VideoDetailResponse,
    VideoDownloadResponse,
    VideoFiltersResponse,
    VideoListResponse,
    VideoUploadResponse,
)
from data.models.video import TimeOfDay, TracingStatus

router = APIRouter(tags=["videos"])


@router.post(
    "/cameras/{camera_id}/videos",
    response_model=VideoUploadResponse,
    status_code=status.HTTP_202_ACCEPTED,
    responses=error_responses(
        {
            401: "Требуется авторизация",
            404: "Камера не найдена",
        }
    ),
)
async def upload_videos(
    camera_id: uuid.UUID,
    current_user: CurrentUserDep,
    video_service: VideoServiceDep,
    files: list[UploadFile] = File(...),
) -> VideoUploadResponse:
    return await video_service.upload_videos(
        camera_uuid=camera_id,
        files=files,
        current_user=current_user,
    )


@router.post(
    "/cameras/{camera_id}/videos/multipart/init",
    response_model=MultipartInitResponse,
    status_code=status.HTTP_201_CREATED,
    responses=error_responses(
        {
            400: "Некорректные параметры загрузки",
            401: "Требуется авторизация",
            404: "Камера не найдена",
        }
    ),
)
async def init_multipart_upload(
    camera_id: uuid.UUID,
    payload: MultipartInitRequest,
    current_user: CurrentUserDep,
    video_service: VideoServiceDep,
) -> MultipartInitResponse:
    return await video_service.init_multipart_upload(
        camera_uuid=camera_id,
        filename=payload.filename,
        size_bytes=payload.size_bytes,
        current_user=current_user,
    )


@router.post(
    "/cameras/{camera_id}/videos/multipart/complete",
    response_model=AcceptedVideoItem,
    status_code=status.HTTP_202_ACCEPTED,
    responses=error_responses(
        {
            400: "Ошибка составной загрузки видео",
            401: "Требуется авторизация",
            403: "Нет доступа к этой сессии загрузки",
            404: "Сессия загрузки или камера не найдена",
        }
    ),
)
async def complete_multipart_upload(
    camera_id: uuid.UUID,
    payload: MultipartCompleteRequest,
    current_user: CurrentUserDep,
    video_service: VideoServiceDep,
) -> AcceptedVideoItem:
    return await video_service.complete_multipart_upload(
        camera_uuid=camera_id,
        upload_id=payload.upload_id,
        parts=payload.parts,
        current_user=current_user,
    )


@router.post(
    "/cameras/{camera_id}/videos/multipart/abort",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses(
        {
            400: "Ошибка составной загрузки видео",
            401: "Требуется авторизация",
            403: "Нет доступа к этой сессии загрузки",
        }
    ),
)
async def abort_multipart_upload(
    camera_id: uuid.UUID,
    payload: MultipartAbortRequest,
    current_user: CurrentUserDep,
    video_service: VideoServiceDep,
) -> Response:
    await video_service.abort_multipart_upload(
        camera_uuid=camera_id,
        upload_id=payload.upload_id,
        current_user=current_user,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/videos",
    response_model=VideoListResponse,
    status_code=status.HTTP_200_OK,
    responses=error_responses({401: "Требуется авторизация"}),
)
async def list_videos(
    current_user: CurrentUserDep,
    video_service: VideoServiceDep,
    camera_uuid: uuid.UUID | None = Query(None),
    q: str | None = Query(None),
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    duration_from: float | None = Query(None, ge=0),
    duration_to: float | None = Query(None, ge=0),
    time_of_day: list[TimeOfDay] | None = Query(None),
    tracing_status: list[TracingStatus] | None = Query(None),
    author_id: list[uuid.UUID] | None = Query(None),
    author: str | None = Query(None),
    sort: Literal["uploaded_at_desc", "uploaded_at_asc"] = Query("uploaded_at_desc"),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
) -> VideoListResponse:
    return await video_service.list_videos(
        current_user=current_user,
        camera_uuid=camera_uuid,
        q=q,
        date_from=date_from,
        date_to=date_to,
        duration_from=duration_from,
        duration_to=duration_to,
        time_of_day=time_of_day,
        tracing_status=tracing_status,
        author_ids=author_id,
        author_search=author,
        sort=sort,
        offset=offset,
        limit=limit,
    )


@router.get(
    "/filters/videos",
    response_model=VideoFiltersResponse,
    status_code=status.HTTP_200_OK,
    responses=error_responses({401: "Требуется авторизация"}),
)
async def get_video_filters(
    current_user: CurrentUserDep,
    video_service: VideoServiceDep,
) -> VideoFiltersResponse:
    return await video_service.get_filter_options()


@router.get(
    "/videos/{video_id}",
    response_model=VideoDetailResponse,
    status_code=status.HTTP_200_OK,
    responses=error_responses(
        {
            401: "Требуется авторизация",
            404: "Видео не найдено",
        }
    ),
)
async def get_video(
    video_id: int,
    current_user: CurrentUserDep,
    video_service: VideoServiceDep,
) -> VideoDetailResponse:
    return await video_service.get_video(video_id=video_id, current_user=current_user)


@router.get(
    "/videos/{video_id}/download",
    response_model=VideoDownloadResponse,
    status_code=status.HTTP_200_OK,
    responses=error_responses(
        {
            401: "Требуется авторизация",
            404: "Видео не найдено",
        }
    ),
)
async def download_video(
    video_id: int,
    current_user: CurrentUserDep,
    video_service: VideoServiceDep,
) -> VideoDownloadResponse:
    return await video_service.get_download_url(video_id=video_id)


@router.delete(
    "/videos/{video_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=error_responses(
        {
            401: "Требуется авторизация",
            403: "Удалить видео может только автор",
            404: "Видео не найдено",
        }
    ),
)
async def delete_video(
    video_id: int,
    current_user: CurrentUserDep,
    video_service: VideoServiceDep,
) -> Response:
    await video_service.delete_video(video_id=video_id, current_user=current_user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
