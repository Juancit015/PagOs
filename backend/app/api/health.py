"""Endpoints de salud: comprueban la API y la conexión a PostgreSQL."""

from typing import Annotated

from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app import __version__
from app.core.db import get_db

router = APIRouter(tags=["health"])

DbSession = Annotated[Session, Depends(get_db)]


@router.get("/health")
def health(db: DbSession) -> JSONResponse:
    """Devuelve 200 si la API y la base de datos responden; 503 si la base falla."""
    payload = {"status": "ok", "database": "ok", "version": __version__}
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        payload = {"status": "error", "database": "unavailable", "version": __version__}
        return JSONResponse(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, content=payload)
    return JSONResponse(content=payload)
