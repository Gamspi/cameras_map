from pydantic import BaseModel


class PaginatedResponse[T](BaseModel):
    """Generic paginated response envelope."""

    items: list[T]
    total: int
    offset: int
    limit: int
