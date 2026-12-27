"""Endpoint autenticado del resumen mensual del dashboard."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.auth.dependencies import CurrentUser
from app.modules.dashboard import service
from app.modules.dashboard.schemas import DashboardSummaryRead

router = APIRouter(prefix="/dashboard", tags=["dashboard"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("/summary", response_model=DashboardSummaryRead)
def dashboard_summary(
    user: CurrentUser,
    db: DbSession,
    month: str | None = None,
) -> DashboardSummaryRead:
    return service.get_summary(db, user, month=month)
