import logging

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)


class AppException(Exception):
    """Base application exception."""

    def __init__(
        self,
        message: str,
        status_code: int = status.HTTP_400_BAD_REQUEST,
        code: str = "APP_ERROR",
    ):
        self.message = message
        self.status_code = status_code
        self.code = code
        super().__init__(self.message)


class NotFoundException[T](AppException):
    """Requested resource was not found."""

    def __init__(
        self,
        resource: str,
        identifier: T,
        code: str = "NOT_FOUND",
    ):
        super().__init__(
            message=f"{resource} with id '{identifier}' not found",
            status_code=status.HTTP_404_NOT_FOUND,
            code=code,
        )


class ConflictException(AppException):
    """Conflict with current resource state or uniqueness constraint."""

    def __init__(
        self,
        message: str = "Resource already exists",
        code: str = "CONFLICT",
    ):
        super().__init__(
            message=message,
            status_code=status.HTTP_409_CONFLICT,
            code=code,
        )


class UnauthorizedException(AppException):
    """Authentication failed or credentials are missing/invalid."""

    def __init__(
        self,
        message: str = "Unauthorized",
        code: str = "UNAUTHORIZED",
    ):
        super().__init__(
            message=message,
            status_code=status.HTTP_401_UNAUTHORIZED,
            code=code,
        )


class ForbiddenException(AppException):
    """Authenticated user lacks permission for the operation."""

    def __init__(
        self,
        message: str = "Forbidden",
        code: str = "FORBIDDEN",
    ):
        super().__init__(
            message=message,
            status_code=status.HTTP_403_FORBIDDEN,
            code=code,
        )


class BadRequestException(AppException):
    """Malformed or semantically invalid client request."""

    def __init__(
        self,
        message: str = "Bad request",
        code: str = "BAD_REQUEST",
    ):
        super().__init__(
            message=message,
            status_code=status.HTTP_400_BAD_REQUEST,
            code=code,
        )


def register_exception_handlers(app: FastAPI) -> None:
    """Register global FastAPI exception handlers returning {"detail", "code"}."""

    @app.exception_handler(AppException)
    async def app_exception_handler(request: Request, exc: AppException):
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.message, "code": exc.code},
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "Internal server error", "code": "INTERNAL_SERVER_ERROR"},
        )
