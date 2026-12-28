from typing import Any

from pydantic import BaseModel


class SSEEventPayload(BaseModel):
    event: str
    data: dict[str, Any]
