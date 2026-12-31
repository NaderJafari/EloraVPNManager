"""add automatic renewal to account

Revision ID: f3a7c2e9b4d1
Revises: e5c1a8d4f7b3
Create Date: 2026-12-30 12:00:00

"""

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = "f3a7c2e9b4d1"
down_revision = "e5c1a8d4f7b3"
branch_labels = None
depends_on = None

FOREIGN_KEY = "fk_account_auto_renew_service_id_service"


def upgrade() -> None:
    with op.batch_alter_table("account") as batch:
        batch.add_column(sa.Column("auto_renew_service_id", sa.Integer()))
        batch.add_column(sa.Column("auto_renew_price", sa.Integer()))
        batch.create_foreign_key(
            FOREIGN_KEY,
            "service",
            ["auto_renew_service_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("account") as batch:
        batch.drop_constraint(FOREIGN_KEY, type_="foreignkey")
        batch.drop_column("auto_renew_price")
        batch.drop_column("auto_renew_service_id")
