"""Endpoint autenticado del resumen estadístico."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.auth.dependencies import CurrentUser
from app.modules.stats import service
from app.modules.stats.schemas import StatsOverviewRead

router = APIRouter(prefix="/stats", tags=["stats"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("/overview", response_model=StatsOverviewRead)
def stats_overview(
    user: CurrentUser,
    db: DbSession,
    date_from: Annotated[str | None, Query(alias="from")] = None,
    date_to: Annotated[str | None, Query(alias="to")] = None,
    granularity: Annotated[str, Query()] = "day",
) -> StatsOverviewRead:
    return service.get_overview(
        db,
        user,
        date_from=date_from,
        date_to=date_to,
        granularity=granularity,
    )
