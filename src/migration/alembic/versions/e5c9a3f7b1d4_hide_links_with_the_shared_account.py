"""hide the links that show an account that everybody shares, until an owner agrees

Revision ID: e5c9a3f7b1d4
Revises: d2b7e5a9c1f8
Create Date: 2026-12-27 12:00:00.000000

"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "e5c9a3f7b1d4"
down_revision = "d2b7e5a9c1f8"
branch_labels = None
depends_on = None

inbound = sa.table("inbound", sa.column("id"), sa.column("settings", sa.JSON()))
link = sa.table(
    "inbound_link",
    sa.column("inbound_id"),
    sa.column("enable", sa.Boolean()),
    sa.column("pinned", sa.Boolean()),
)


def upgrade() -> None:
    # before this version Elora wrote no links for these types, so nobody has agreed
    shared = sa.select(inbound.c.id).where(
        inbound.c.settings["protocol"].as_string().in_(("http", "mixed"))
    )
    op.execute(
        link.update()
        .where(link.c.pinned.is_(False), link.c.inbound_id.in_(shared))
        .values(enable=False)
    )


def downgrade() -> None:
    pass  # which links were shown before is not known any more
