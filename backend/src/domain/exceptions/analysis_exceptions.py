from core.exceptions import ConflictException


class TracingNotReadyException(ConflictException):
    def __init__(
        self,
        message: str = (
            "Анализ можно запустить только для видео с готовыми трассами (status=done)"
        ),
    ):
        super().__init__(message=message, code="TRACING_NOT_READY")
