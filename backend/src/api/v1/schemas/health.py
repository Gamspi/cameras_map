from typing import Literal

from pydantic import BaseModel


class DependencyCheck(BaseModel):
    """Health status of a single dependency."""

    status: Literal["up", "down"]
    detail: str | None = None


class HealthCheck(BaseModel):
    """Aggregate API health status and per-dependency results."""

    status: Literal["healthy", "unhealthy"]
    checks: dict[str, DependencyCheck]
