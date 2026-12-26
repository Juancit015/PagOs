"""Endpoints públicos de metadatos: monedas y oficios."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.meta import service
from app.modules.meta.schemas import CurrenciesResponse, OccupationsResponse

router = APIRouter(prefix="/meta", tags=["meta"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("/currencies", response_model=CurrenciesResponse)
def get_currencies(db: DbSession) -> CurrenciesResponse:
    return service.list_currencies(db)


@router.get("/occupations", response_model=OccupationsResponse)
def get_occupations() -> OccupationsResponse:
    return service.list_occupations()
