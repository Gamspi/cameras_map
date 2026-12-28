import uuid

from core.exceptions import BadRequestException, NotFoundException


class CameraNotFoundException(NotFoundException[uuid.UUID]):
    def __init__(self, camera_id: uuid.UUID):
        super().__init__(
            resource="Камера",
            identifier=camera_id,
            code="CAMERA_NOT_FOUND",
        )
        self.message = f"Камера с id '{camera_id}' не найдена"
        self.args = (self.message,)


class InvalidBBoxException(BadRequestException):
    def __init__(
        self,
        message: str = (
            "Некорректный параметр bbox. Ожидается формат "
            "minLon,minLat,maxLon,maxLat"
        ),
    ):
        super().__init__(message=message, code="INVALID_BBOX")
