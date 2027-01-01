"""Etapa 5: importaciones CSV/XLSX.

Revision ID: 0004_imports
Revises: 0003_categories_payments
Create Date: 2026-12-31
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0004_imports"
down_revision: str | None = "0003_categories_payments"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "imports",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("original_filename", sa.String(255), nullable=False),
        sa.Column("file_hash", sa.CHAR(64), nullable=False),
        sa.Column("status", sa.String(12), nullable=False, server_default="draft"),
        sa.Column("mapping", postgresql.JSONB(), nullable=True),
        sa.Column("columns", postgresql.JSONB(), nullable=False),
        sa.Column(
            "skip_duplicates",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("true"),
        ),
        sa.Column(
            "currency_code",
            sa.CHAR(3),
            sa.ForeignKey("currencies.code"),
            nullable=False,
        ),
        sa.Column("row_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("imported_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("skipped_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("error_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status IN ('draft', 'confirmed', 'discarded')",
            name="ck_imports_status",
        ),
    )
    op.execute("CREATE INDEX ix_imports_user_created_at ON imports (user_id, created_at DESC)")

    op.create_table(
        "import_rows",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column(
            "import_id",
            sa.Uuid(),
            sa.ForeignKey("imports.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("row_number", sa.Integer(), nullable=False),
        sa.Column("raw", postgresql.JSONB(), nullable=False),
        sa.Column("parsed_date", sa.Date(), nullable=True),
        sa.Column("parsed_amount_cents", sa.BigInteger(), nullable=True),
        sa.Column("parsed_description", sa.String(200), nullable=True),
        sa.Column("parsed_category_name", sa.String(80), nullable=True),
        sa.Column(
            "category_id",
            sa.Uuid(),
            sa.ForeignKey("categories.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("error_message", sa.String(300), nullable=True),
        sa.Column(
            "duplicate_of_payment_id",
            sa.Uuid(),
            sa.ForeignKey("payments.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "payment_id",
            sa.Uuid(),
            sa.ForeignKey("payments.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.CheckConstraint(
            "status IN ('valid', 'error', 'duplicate', 'imported', 'skipped')",
            name="ck_import_rows_status",
        ),
        sa.UniqueConstraint("import_id", "row_number", name="uq_import_rows_import_row_number"),
    )
    op.create_index("ix_import_rows_import_id", "import_rows", ["import_id"])

    op.create_foreign_key(
        "fk_payments_import_id_imports",
        "payments",
        "imports",
        ["import_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_payments_import_id", "payments", ["import_id"])


def downgrade() -> None:
    op.drop_index("ix_payments_import_id", table_name="payments")
    op.drop_constraint("fk_payments_import_id_imports", "payments", type_="foreignkey")
    op.drop_index("ix_import_rows_import_id", table_name="import_rows")
    op.drop_table("import_rows")
    op.drop_index("ix_imports_user_created_at", table_name="imports")
    op.drop_table("imports")
