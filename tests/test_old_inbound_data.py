"""The migration that drops the inbound configs keeps everything else."""

import os
import unittest

import sqlalchemy as sa
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory

KEPT = "id, host_id, key, remark, enable, type"
OLD = {
    "port",
    "domain",
    "request_host",
    "sni",
    "address",
    "path",
    "develop",
    "security",
}


class MigrationTest(unittest.TestCase):
    def setUp(self):
        engine = sa.create_engine(os.environ.get("MIGRATION_TEST_URL", "sqlite://"))
        self.addCleanup(engine.dispose)
        self.conn = engine.connect()
        self.addCleanup(self.conn.close)  # rolls back
        self.revision = (
            ScriptDirectory.from_config(Config("alembic.ini"))
            .get_revision("e5c1a8d4f7b3")
            .module
        )
        security, network, finger_print = (
            sa.Enum(*self.revision.ENUMS[name], name=name)
            for name in ("inboundsecurity", "inboundnetwork", "inboundfingerprint")
        )
        kind = sa.Enum(*self.revision.TYPES, name="inboundtype")
        tables = sa.MetaData()
        texts = ("domain", "request_host", "sni", "address")
        sa.Table(
            "inbound",
            tables,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("host_id", sa.Integer),
            sa.Column("key", sa.Integer, index=True, nullable=False),
            sa.Column("remark", sa.String(128), index=True),
            sa.Column("port", sa.Integer, index=True),
            *(sa.Column(name, sa.String(128), index=True) for name in texts),
            sa.Column("path", sa.String(400)),
            sa.Column("enable", sa.Boolean),
            sa.Column("develop", sa.Boolean),
            sa.Column("security", security, nullable=False),
            sa.Column("type", kind, nullable=False),
            sa.UniqueConstraint("host_id", "key"),
        )
        sa.Table(
            "inbound_link",
            tables,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("inbound_id", sa.ForeignKey("inbound.id", ondelete="CASCADE")),
            sa.Column("sni", sa.String(128)),
        )
        sa.Table(
            "inbound_config",
            tables,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("inbound_id", sa.ForeignKey("inbound.id")),
            sa.Column("security", security),
            sa.Column("network", network),
            sa.Column("finger_print", finger_print),
            sa.Column("type", kind),
        )
        tables.create_all(self.conn)
        self.run_sql(
            "INSERT INTO inbound (id, host_id, key, remark, port, sni, enable, "
            "develop, security, type) VALUES "
            "(1, 1, 7, 'Berlin', 443, 'old.example.com', true, false, 'default', 'default'), "
            "(2, 1, 8, 'Paris', NULL, NULL, false, NULL, 'reality', 'Trojan')"
        )
        self.run_sql("INSERT INTO inbound_link VALUES (5, 1, 'link.example.com')")
        self.run_sql(
            "INSERT INTO inbound_config VALUES (3, 1, 'default', 'ws', 'chrome', 'default'), "
            "(4, NULL, 'none', 'tcp', 'default', 'VMess')"
        )

    def run_sql(self, text):
        result = self.conn.execute(sa.text(text))
        return result.all() if result.returns_rows else None

    def run_revision(self, step):
        with Operations.context(MigrationContext.configure(self.conn)):
            getattr(self.revision, step)()

    def columns(self):
        return {c["name"] for c in sa.inspect(self.conn).get_columns("inbound")}

    def kept(self):
        return (
            self.run_sql(f"SELECT {KEPT} FROM inbound ORDER BY id"),
            self.run_sql("SELECT * FROM inbound_link"),
        )

    def test_up_down_and_up(self):
        before, columns = self.kept(), self.columns()
        self.run_revision("upgrade")
        self.assertEqual(self.kept(), before)
        self.assertEqual(self.columns(), columns - OLD)
        tables = sa.inspect(self.conn).get_table_names()
        self.assertEqual(set(tables), {"inbound", "inbound_link"})
        if self.conn.dialect.name == "postgresql":
            names = {e["name"] for e in sa.inspect(self.conn).get_enums()}
            self.assertEqual(names, {"inboundtype"})

        self.run_revision("downgrade")
        self.assertEqual(self.kept(), before)
        self.assertEqual(self.columns(), columns)
        filled = self.run_sql("SELECT port, sni, develop, security FROM inbound")
        self.assertEqual(
            [tuple(row) for row in filled], [(0, "", False, "default")] * 2
        )
        self.assertEqual(self.run_sql("SELECT * FROM inbound_config"), [])
        # as the version before writes them
        self.run_sql(
            "INSERT INTO inbound (id, host_id, key, port, security, type) "
            "VALUES (3, 1, 9, 0, 'default', 'default')"
        )
        self.run_sql(
            "INSERT INTO inbound_config (id, inbound_id, finger_print, security, "
            "network, type) VALUES (1, 3, 'chrome', 'reality', 'splithttp', 'default')"
        )

        self.run_revision("upgrade")
        self.assertEqual(self.columns(), columns - OLD)


if __name__ == "__main__":
    unittest.main()
