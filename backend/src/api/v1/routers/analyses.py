import uuid
from datetime import date

from fastapi import APIRouter, Query, status

from api.dependencies import AnalysisServiceDep, CurrentUserDep
from api.v1.schemas.analyses import (
    AnalysisCreateRequest,
    AnalysisItem,
    AnalysisListResponse,
)
from api.v1.schemas.errors import error_responses
from data.models.analysis import AnalysisStatus, AnalysisType

router = APIRouter(tags=["analyses"])


@router.post(
    "/videos/{video_id}/analyses",
    response_model=AnalysisItem,
    status_code=status.HTTP_202_ACCEPTED,
    responses=error_responses(
        {
            401: "Требуется авторизация",
            404: "Видео не найдено",
            409: "Анализ можно запустить только для видео с готовыми трассами (status=done)",
        }
    ),
)
async def create_analysis(
    video_id: int,
    payload: AnalysisCreateRequest,
    current_user: CurrentUserDep,
    analysis_service: AnalysisServiceDep,
) -> AnalysisItem:
    return await analysis_service.create_analysis(
        video_id=video_id,
        analysis_type=payload.type,
        current_user=current_user,
    )


@router.get(
    "/cameras/{camera_id}/analyses",
    response_model=AnalysisListResponse,
    status_code=status.HTTP_200_OK,
    responses=error_responses(
        {
            401: "Требуется авторизация",
            404: "Камера не найдена",
        }
    ),
)
async def list_camera_analyses(
    camera_id: uuid.UUID,
    current_user: CurrentUserDep,
    analysis_service: AnalysisServiceDep,
    type: list[AnalysisType] | None = Query(None),
    status: list[AnalysisStatus] | None = Query(None),
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    author_id: list[uuid.UUID] | None = Query(None),
    video_id: int | None = Query(None),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
) -> AnalysisListResponse:
    return await analysis_service.list_camera_analyses(
        camera_uuid=camera_id,
        types=type,
        statuses=status,
        date_from=date_from,
        date_to=date_to,
        author_ids=author_id,
        video_id=video_id,
        offset=offset,
        limit=limit,
    )
