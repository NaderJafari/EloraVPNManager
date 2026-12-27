"""drop the inbound configs and the columns that links replaced

The data is gone after this. The downgrade makes the table and the columns again,
but the table is empty.

Revision ID: e5c1a8d4f7b3
Revises: e5c9a3f7b1d4
Create Date: 2026-12-27 12:00:00

"""

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision = "e5c1a8d4f7b3"
down_revision = "e5c9a3f7b1d4"
branch_labels = None
depends_on = None

INDEXED = ("port", "domain", "request_host", "sni", "address")
CONFIG_INDEXED = ("id", "remark", "port", "domain", "host", "sni", "address")
# `inboundtype` stays: inbound.type uses it
ENUMS = {
    "inboundsecurity": ("default", "none", "reality"),
    "inboundfingerprint": ("default", "chrome", "firefox"),
    "inboundnetwork": (
        "ws",
        "tcp",
        "grpc",
        "kcp",
        "http",
        "httpupgrade",
        "splithttp",
    ),
}
TYPES = ("default", "VMess", "Trojan", "Shadowsocks")


def _fail_fast() -> None:
    # /sub reads `inbound`: better a failed update than customers who wait
    if op.get_bind().dialect.name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '10s'")


def upgrade() -> None:
    _fail_fast()
    op.drop_table("inbound_config")
    for name in INDEXED:
        op.drop_index(f"ix_inbound_{name}", table_name="inbound")
    with op.batch_alter_table("inbound") as batch:
        for name in (*INDEXED, "path", "develop", "security"):
            batch.drop_column(name)
    if op.get_bind().dialect.name == "postgresql":
        for name in ENUMS:
            op.execute(f"DROP TYPE {name}")


def _enum(name: str) -> sa.Enum:
    return sa.Enum(*ENUMS[name], name=name)


def downgrade() -> None:
    _fail_fast()
    if op.get_bind().dialect.name == "postgresql":
        _enum("inboundsecurity").create(op.get_bind())
    # the version before cannot show a row without these
    with op.batch_alter_table("inbound") as batch:
        batch.add_column(sa.Column("port", sa.Integer(), server_default="0"))
        for name in ("domain", "request_host", "sni", "address"):
            batch.add_column(sa.Column(name, sa.String(128), server_default=""))
        batch.add_column(sa.Column("path", sa.String(400), server_default=""))
        batch.add_column(
            sa.Column("develop", sa.Boolean(), server_default=sa.false())
        )
        batch.add_column(
            sa.Column(
                "security",
                _enum("inboundsecurity"),
                nullable=False,
                server_default="default",
            )
        )
    with op.batch_alter_table("inbound") as batch:
        for name in (*INDEXED, "path", "develop", "security"):
            batch.alter_column(name, server_default=None)
    for name in INDEXED:
        op.create_index(f"ix_inbound_{name}", "inbound", [name])
    texts = [
        sa.Column(name, sa.String(128))
        for name in ("remark", "domain", "host", "sni", "address")
    ]
    # the types that exist by now are not made a second time
    postgres = op.get_bind().dialect.name == "postgresql"
    security, kind = _enum("inboundsecurity"), sa.Enum(*TYPES, name="inboundtype")
    if postgres:
        from sqlalchemy.dialects.postgresql import ENUM

        security = ENUM(name="inboundsecurity", create_type=False)
        kind = ENUM(name="inboundtype", create_type=False)
    op.create_table(
        "inbound_config",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("inbound_id", sa.Integer(), sa.ForeignKey("inbound.id")),
        *texts,
        sa.Column("port", sa.Integer()),
        *(
            sa.Column(name, sa.String(400))
            for name in ("path", "pbk", "sid", "spx", "alpn")
        ),
        sa.Column("enable", sa.Boolean()),
        sa.Column("develop", sa.Boolean()),
        sa.Column("finger_print", _enum("inboundfingerprint"), nullable=False),
        sa.Column("security", security, nullable=False),
        sa.Column("network", _enum("inboundnetwork"), nullable=False),
        sa.Column("type", kind, nullable=False),
        sa.Column("created_at", sa.DateTime()),
        sa.Column("modified_at", sa.DateTime()),
    )
    for name in CONFIG_INDEXED:
        op.create_index(f"ix_inbound_config_{name}", "inbound_config", [name])
