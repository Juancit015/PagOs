"""Reglas de negocio de metadatos: monedas y oficios."""

from fastapi import status
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.meta import repository
from app.modules.meta.constants import OCCUPATIONS
from app.modules.meta.schemas import CurrenciesResponse, CurrencyRead, OccupationsResponse


def list_currencies(db: Session) -> CurrenciesResponse:
    """Devuelve las monedas disponibles en el catálogo."""
    currencies = repository.list_currencies(db)
    return CurrenciesResponse(
        items=[CurrencyRead.model_validate(currency) for currency in currencies]
    )


def list_occupations() -> OccupationsResponse:
    """Devuelve los oficios disponibles."""
    return OccupationsResponse(items=list(OCCUPATIONS))


def ensure_currency_exists(db: Session, code: str) -> None:
    """Valida que el código ISO 4217 exista en el catálogo."""
    if repository.get_currency(db, code) is None:
        raise AppError(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "invalid_currency",
            "La moneda seleccionada no es válida.",
        )
