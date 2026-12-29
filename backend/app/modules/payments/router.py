"""Endpoints autenticados de ingresos."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.auth.dependencies import CurrentUser
from app.modules.payments import service
from app.modules.payments.schemas import (
    PaymentCreate,
    PaymentListResponse,
    PaymentRead,
    PaymentUpdate,
)

router = APIRouter(prefix="/payments", tags=["payments"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=PaymentListResponse)
def list_payments(
    user: CurrentUser,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    date_from: Annotated[str | None, Query(alias="from")] = None,
    date_to: Annotated[str | None, Query(alias="to")] = None,
    category_id: Annotated[uuid.UUID | None, Query()] = None,
    q: Annotated[str | None, Query()] = None,
    sort: Annotated[str, Query()] = "date_desc",
) -> PaymentListResponse:
    return service.list_payments(
        db,
        user,
        limit=limit,
        offset=offset,
        date_from=date_from,
        date_to=date_to,
        category_id=category_id,
        q=q,
        sort=sort,
    )


@router.post("", response_model=PaymentRead, status_code=status.HTTP_201_CREATED)
def create_payment(
    payload: PaymentCreate,
    user: CurrentUser,
    db: DbSession,
) -> PaymentRead:
    return service.create_payment(db, user, payload)


@router.get("/{payment_id}", response_model=PaymentRead)
def get_payment(
    payment_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
) -> PaymentRead:
    return service.get_payment(db, user, payment_id)


@router.patch("/{payment_id}", response_model=PaymentRead)
def update_payment(
    payment_id: uuid.UUID,
    payload: PaymentUpdate,
    user: CurrentUser,
    db: DbSession,
) -> PaymentRead:
    return service.update_payment(db, user, payment_id, payload)


@router.delete("/{payment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_payment(
    payment_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
) -> None:
    service.delete_payment(db, user, payment_id)
