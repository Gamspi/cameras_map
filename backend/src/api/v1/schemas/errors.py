from pydantic import BaseModel


class ErrorDetail(BaseModel):
    """Unified error payload returned by exception handlers."""

    detail: str
    code: str


def error_responses(codes: dict[int, str]) -> dict[int, dict]:
    return {
        code: {"model": ErrorDetail, "description": description}
        for code, description in codes.items()
    }
