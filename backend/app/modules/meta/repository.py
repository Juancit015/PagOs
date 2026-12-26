"""Acceso a datos del catálogo de monedas."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.meta.models import Currency


def list_currencies(db: Session) -> list[Currency]:
    return list(db.scalars(select(Currency).order_by(Currency.code)).all())


def get_currency(db: Session, code: str) -> Currency | None:
    return db.get(Currency, code)
