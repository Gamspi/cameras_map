"""FastAPI dependency providers and Annotated aliases.

Stage 2+ will add repository/service providers and get_current_user here.
"""

from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import get_db

DbSessionDep = Annotated[AsyncSession, Depends(get_db)]
