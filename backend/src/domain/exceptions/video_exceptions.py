from core.exceptions import ForbiddenException, NotFoundException


class VideoNotFoundException(NotFoundException[int]):
    def __init__(self, video_id: int):
        super().__init__(
            resource="Видео",
            identifier=video_id,
            code="VIDEO_NOT_FOUND",
        )
        self.message = f"Видео с id '{video_id}' не найдено"
        self.args = (self.message,)


class VideoDeleteForbiddenException(ForbiddenException):
    def __init__(self, message: str = "Удалить видео может только автор"):
        super().__init__(message=message, code="VIDEO_DELETE_FORBIDDEN")
