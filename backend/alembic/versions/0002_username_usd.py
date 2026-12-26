"""Etapa 2 (ajuste): usuario en lugar de email y moneda por defecto USD.

Revision ID: 0002_username_usd
Revises: 0001_accounts
Create Date: 2026-12-26
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0002_username_usd"
down_revision: str | None = "0001_accounts"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("username", postgresql.CITEXT(), nullable=True),
    )

    # Migra las cuentas existentes derivando un usuario válido del email anterior.
    op.execute(
        """
        DO $$
        DECLARE
            r RECORD;
            base TEXT;
            candidate TEXT;
            suffix INT;
        BEGIN
            FOR r IN SELECT id, email FROM users ORDER BY created_at, id LOOP
                base := lower(
                    regexp_replace(split_part(r.email, '@', 1), '[^a-zA-Z0-9._-]', '', 'g')
                );
                base := regexp_replace(base, '^[^a-z0-9]+', '');
                IF length(base) < 3 THEN
                    base := 'usuario-' || substring(replace(r.id::text, '-', '') from 1 for 8);
                END IF;
                base := left(base, 30);
                candidate := base;
                suffix := 1;
                WHILE EXISTS (
                    SELECT 1 FROM users u WHERE u.username = candidate AND u.id <> r.id
                ) LOOP
                    suffix := suffix + 1;
                    candidate := left(base, 30 - length(suffix::text) - 1)
                        || '-' || suffix::text;
                END LOOP;
                UPDATE users SET username = candidate WHERE id = r.id;
            END LOOP;
        END $$;
        """
    )

    op.alter_column(
        "users",
        "username",
        existing_type=postgresql.CITEXT(),
        nullable=False,
    )
    op.create_unique_constraint("users_username_key", "users", ["username"])
    op.drop_column("users", "email")

    # El dólar estadounidense pasa a ser la moneda por defecto.
    op.alter_column(
        "profiles",
        "currency_code",
        existing_type=sa.CHAR(3),
        server_default="USD",
        existing_nullable=False,
    )
    op.execute("UPDATE profiles SET currency_code = 'USD' WHERE currency_code = 'PEN'")


def downgrade() -> None:
    op.alter_column(
        "profiles",
        "currency_code",
        existing_type=sa.CHAR(3),
        server_default="PEN",
        existing_nullable=False,
    )

    op.add_column(
        "users",
        sa.Column("email", postgresql.CITEXT(), nullable=True),
    )
    op.execute("UPDATE users SET email = username::text || '@local.invalid' WHERE email IS NULL")
    op.alter_column(
        "users",
        "email",
        existing_type=postgresql.CITEXT(),
        nullable=False,
    )
    op.create_unique_constraint("users_email_key", "users", ["email"])
    op.drop_constraint("users_username_key", "users", type_="unique")
    op.drop_column("users", "username")
