from collections.abc import AsyncGenerator

from fastapi import APIRouter, Request, status
from fastapi.responses import StreamingResponse

from api.dependencies import CurrentUserDep, EventsServiceDep
from api.v1.schemas.errors import error_responses

router = APIRouter(tags=["events"])


@router.get(
    "/events/stream",
    status_code=status.HTTP_200_OK,
    responses=error_responses({401: "Требуется авторизация"}),
)
async def events_stream(
    request: Request,
    current_user: CurrentUserDep,
    events_service: EventsServiceDep,
) -> StreamingResponse:
    async def event_generator() -> AsyncGenerator[str, None]:
        async for item in events_service.subscribe(heartbeat_sec=15.0):
            if await request.is_disconnected():
                break
            if item is None:
                yield ": keep-alive\n\n"
                continue
            event_type, data_json = item
            yield f"event: {event_type}\ndata: {data_json}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
