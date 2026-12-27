"""add the tunnel address of each customer

Revision ID: d2b7e5a9c1f8
Revises: c4f7a1d9b2e6
Create Date: 2026-12-26 18:00:00.000000

"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "d2b7e5a9c1f8"
down_revision = "c4f7a1d9b2e6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "inbound_address",
        sa.Column("account_id", sa.Integer(), nullable=False),
        sa.Column("inbound_id", sa.Integer(), nullable=False),
        sa.Column("address", sa.String(128), nullable=False),
        sa.ForeignKeyConstraint(["account_id"], ["account.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["inbound_id"], ["inbound.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("account_id", "inbound_id"),
    )
    op.create_index(
        op.f("ix_inbound_address_inbound_id"), "inbound_address", ["inbound_id"]
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_inbound_address_inbound_id"), table_name="inbound_address")
    op.drop_table("inbound_address")
