"""Modelo de ingresos (pagos recibidos) de cada usuario."""

from __future__ import annotations

import uuid
from datetime import UTC, date, datetime

from sqlalchemy import (
    CHAR,
    BigInteger,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.modules.categories.models import Category

MAX_AMOUNT_CENTS = 99_999_999_999


def utcnow() -> datetime:
    return datetime.now(UTC)


class Payment(Base):
    __tablename__ = "payments"
    __table_args__ = (
        CheckConstraint(
            "amount_cents > 0 AND amount_cents <= 99999999999",
            name="ck_payments_amount_range",
        ),
        CheckConstraint(
            "source IN ('manual', 'import')",
            name="ck_payments_source",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    amount_cents: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency_code: Mapped[str] = mapped_column(
        CHAR(3),
        ForeignKey("currencies.code"),
        nullable=False,
    )
    paid_on: Mapped[date] = mapped_column(Date, nullable=False)
    description: Mapped[str | None] = mapped_column(String(200), nullable=True)
    category_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("categories.id", ondelete="SET NULL"),
        nullable=True,
    )
    source: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
        default="manual",
        server_default="manual",
    )
    import_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("imports.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    category: Mapped[Category | None] = relationship()


Index("ix_payments_user_paid_on", Payment.user_id, Payment.paid_on.desc())
Index(
    "ix_payments_user_currency_paid_on",
    Payment.user_id,
    Payment.currency_code,
    Payment.paid_on,
)
Index("ix_payments_user_category", Payment.user_id, Payment.category_id)
Index("ix_payments_import_id", Payment.import_id)
