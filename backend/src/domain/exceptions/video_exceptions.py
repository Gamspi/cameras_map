from fastapi import status

from core.exceptions import (
    AppException,
    BadRequestException,
    ForbiddenException,
    NotFoundException,
)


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


class UploadSessionNotFoundException(AppException):
    def __init__(self, message: str = "Сессия загрузки не найдена или истекла"):
        super().__init__(
            message=message,
            status_code=status.HTTP_404_NOT_FOUND,
            code="UPLOAD_SESSION_NOT_FOUND",
        )


class UploadSessionForbiddenException(ForbiddenException):
    def __init__(self, message: str = "Нет доступа к этой сессии загрузки"):
        super().__init__(message=message, code="UPLOAD_SESSION_FORBIDDEN")


class MultipartUploadException(BadRequestException):
    def __init__(self, message: str = "Ошибка составной загрузки видео"):
        super().__init__(message=message, code="MULTIPART_UPLOAD_ERROR")
