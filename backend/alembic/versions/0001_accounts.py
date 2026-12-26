"""Etapa 2: usuarios, perfiles, monedas y ajustes.

Revision ID: 0001_accounts
Revises:
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0001_accounts"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS citext")

    currencies = op.create_table(
        "currencies",
        sa.Column("code", sa.CHAR(3), primary_key=True),
        sa.Column("name", sa.String(60), nullable=False),
        sa.Column("symbol", sa.String(8), nullable=False),
        sa.Column(
            "decimal_places",
            sa.SmallInteger(),
            nullable=False,
            server_default="2",
        ),
    )
    op.bulk_insert(
        currencies,
        [
            {"code": "PEN", "name": "Sol peruano", "symbol": "S/", "decimal_places": 2},
            {"code": "USD", "name": "Dólar estadounidense", "symbol": "$", "decimal_places": 2},
            {"code": "EUR", "name": "Euro", "symbol": "€", "decimal_places": 2},
        ],
    )

    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("email", postgresql.CITEXT(), nullable=False, unique=True),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column(
            "is_admin",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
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

    op.create_table(
        "profiles",
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("display_name", sa.String(60), nullable=False),
        sa.Column("bio", sa.String(300), nullable=True),
        sa.Column("avatar_path", sa.Text(), nullable=True),
        sa.Column("occupation", sa.String(40), nullable=False),
        sa.Column("occupation_custom", sa.String(60), nullable=True),
        sa.Column(
            "currency_code",
            sa.CHAR(3),
            sa.ForeignKey("currencies.code"),
            nullable=False,
            server_default="PEN",
        ),
        sa.Column(
            "timezone",
            sa.String(64),
            nullable=False,
            server_default="America/Lima",
        ),
        sa.Column("locale", sa.String(10), nullable=False, server_default="es"),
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

    op.create_table(
        "app_settings",
        sa.Column("key", sa.String(60), primary_key=True),
        sa.Column("value", postgresql.JSONB(), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    op.execute("INSERT INTO app_settings (key, value) VALUES ('ai.active_provider', 'null'::jsonb)")


def downgrade() -> None:
    op.drop_table("app_settings")
    op.drop_table("profiles")
    op.drop_table("users")
    op.drop_table("currencies")
