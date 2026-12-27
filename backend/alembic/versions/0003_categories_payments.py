"""Etapa 3: categorías e ingresos.

Revision ID: 0003_categories_payments
Revises: 0002_username_usd
Create Date: 2026-12-26
"""

import uuid
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003_categories_payments"
down_revision: str | None = "0002_username_usd"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SYSTEM_CATEGORY_SPECS: tuple[tuple[str, str], ...] = (
    ("jornal", "Jornal / trabajo diario"),
    ("servicios", "Servicios"),
    ("ventas", "Ventas"),
    ("propinas", "Propinas"),
    ("comisiones", "Comisiones"),
    ("otros", "Otros"),
)


def _system_category_id(key: str) -> uuid.UUID:
    return uuid.uuid5(uuid.NAMESPACE_URL, f"pagos:category:{key}")


def upgrade() -> None:
    categories = op.create_table(
        "categories",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("name", sa.String(40), nullable=False),
        sa.Column(
            "is_active",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.execute(
        """
        CREATE UNIQUE INDEX uq_categories_owner_name
        ON categories (
            COALESCE(user_id, '00000000-0000-0000-0000-000000000000'::uuid),
            lower(name)
        )
        """
    )
    op.bulk_insert(
        categories,
        [
            {
                "id": _system_category_id(key),
                "user_id": None,
                "name": name,
                "is_active": True,
            }
            for key, name in SYSTEM_CATEGORY_SPECS
        ],
    )

    op.create_table(
        "payments",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("amount_cents", sa.BigInteger(), nullable=False),
        sa.Column(
            "currency_code",
            sa.CHAR(3),
            sa.ForeignKey("currencies.code"),
            nullable=False,
        ),
        sa.Column("paid_on", sa.Date(), nullable=False),
        sa.Column("description", sa.String(200), nullable=True),
        sa.Column(
            "category_id",
            sa.Uuid(),
            sa.ForeignKey("categories.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "source",
            sa.String(10),
            nullable=False,
            server_default="manual",
        ),
        sa.Column("import_id", sa.Uuid(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(
            "amount_cents > 0 AND amount_cents <= 99999999999",
            name="ck_payments_amount_range",
        ),
        sa.CheckConstraint(
            "source IN ('manual', 'import')",
            name="ck_payments_source",
        ),
    )
    op.execute("CREATE INDEX ix_payments_user_paid_on ON payments (user_id, paid_on DESC)")
    op.create_index(
        "ix_payments_user_currency_paid_on",
        "payments",
        ["user_id", "currency_code", "paid_on"],
    )
    op.create_index(
        "ix_payments_user_category",
        "payments",
        ["user_id", "category_id"],
    )


def downgrade() -> None:
    op.drop_table("payments")
    op.drop_table("categories")
