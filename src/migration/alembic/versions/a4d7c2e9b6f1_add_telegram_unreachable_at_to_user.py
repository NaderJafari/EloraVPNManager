"""remember customers that Telegram cannot deliver to

Empty for everyone at first: the next message to a customer fills it.

Revision ID: a4d7c2e9b6f1
Revises: f3a7c2e9b4d1
Create Date: 2026-12-31 08:00:00

"""

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = "a4d7c2e9b6f1"
down_revision = "f3a7c2e9b4d1"
branch_labels = None
depends_on = None


def _fail_fast() -> None:
    # better a failed update than customers who wait for the table
    if op.get_bind().dialect.name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '10s'")


def upgrade() -> None:
    _fail_fast()
    op.add_column(
        "user", sa.Column("telegram_unreachable_at", sa.DateTime(), nullable=True)
    )


def downgrade() -> None:
    _fail_fast()
    op.drop_column("user", "telegram_unreachable_at")
