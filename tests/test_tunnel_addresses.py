"""The address that x-ui gives each customer of a tunnel, and the links with it.

CI runs MigrationTest on PostgreSQL too, with MIGRATION_TEST_URL.
"""

import base64
import os
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, unquote, urlsplit

import sqlalchemy as sa
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory

from src.accounts.models import Account
from src.accounts.service import remove_account
from src.hosts.models import Host
from src.hosts.service import remove_host
from src.inbounds import accounts, refresh, switch
from src.inbounds.accounts import address_of, save_addresses
from src.inbounds.keys import client_key
from src.inbounds.models import (
    PREVIEW_TUNNEL_ADDRESS,
    Inbound,
    InboundAddress,
    InboundConfig,
    InboundLink,
)
from src.inbounds.schemas import InboundModify
from src.inbounds.service import remove_inbound, update_inbound
from src.inbounds.writer import NoLink, Own, defaults, write
from src.jobs import account_jobs
from src.subscription import router as subscription
from src.users.models import User
from src.users.service import remove_user
from tests.test_following_links import READ, FollowingCase
from tests.test_inbound_accounts import AccountsCase
from tests.test_inbounds_api import UUID
from tests.test_lock_order import record_locks

ADDRESS = "10.0.0.2/32"
TUNNELS = ("wireguard", "amneziawg")
KEY = client_key({"protocol": "wireguard"}, UUID, "")["privateKey"]
SERVER_KEY = "bWFkZS11cC1zZXJ2ZXIta2V5LW9mLTMyLWJ5dGVzISE="


class MigrationTest(unittest.TestCase):
    def setUp(self):
        engine = sa.create_engine(os.environ.get("MIGRATION_TEST_URL", "sqlite://"))
        self.addCleanup(engine.dispose)
        self.conn = engine.connect()
        self.addCleanup(self.conn.close)  # rolls back
        if self.conn.dialect.name == "sqlite":
            self.conn.execute(sa.text("PRAGMA foreign_keys=ON"))
        for name in ("account", "inbound"):
            self.conn.execute(sa.text(f"CREATE TABLE {name} (id INTEGER PRIMARY KEY)"))
            self.conn.execute(sa.text(f"INSERT INTO {name} VALUES (1), (2)"))
        scripts = ScriptDirectory.from_config(Config("alembic.ini"))
        self.revision = scripts.get_revision("d2b7e5a9c1f8").module

    def run_revision(self, step):
        with Operations.context(MigrationContext.configure(self.conn)):
            getattr(self.revision, step)()

    def test_up_and_down(self):
        self.run_revision("upgrade")
        inspector = sa.inspect(self.conn)
        columns = {
            column["name"]: (str(column["type"]), column["nullable"])
            for column in inspector.get_columns("inbound_address")
        }
        self.assertEqual(
            columns,
            {
                "account_id": ("INTEGER", False),
                "inbound_id": ("INTEGER", False),
                "address": ("VARCHAR(128)", False),
            },
        )
        self.assertEqual(
            inspector.get_pk_constraint("inbound_address")["constrained_columns"],
            ["account_id", "inbound_id"],
        )
        self.assertEqual(
            [i["column_names"] for i in inspector.get_indexes("inbound_address")],
            [["inbound_id"]],
        )
        self.conn.execute(
            sa.text(
                "INSERT INTO inbound_address VALUES (1, 1, 'a'), (1, 2, 'b'), (2, 2, 'c')"
            )
        )
        self.conn.execute(sa.text("DELETE FROM inbound WHERE id = 1"))
        self.conn.execute(sa.text("DELETE FROM account WHERE id = 2"))
        rows = self.conn.execute(sa.text("SELECT address FROM inbound_address"))
        self.assertEqual(rows.scalars().all(), ["b"])
        self.run_revision("downgrade")
        self.assertEqual(
            set(sa.inspect(self.conn).get_table_names()), {"account", "inbound"}
        )


class AddressCase(AccountsCase):
    def setUp(self):
        super().setUp()
        sa.event.listen(self.engine, "before_cursor_execute", self.count)
        self.changes = []
        self.bob, self.eve = self.add_account("bob"), self.add_account("eve")

    def count(self, conn, cursor, statement, *rest):
        if "inbound_address" in statement and not statement.startswith("SELECT"):
            self.changes.append(statement)

    def tunnel(self, key=1, protocol="wireguard", settings=None):
        self.xui.protocols[key] = protocol
        self.xui.settings[key] = settings or {}
        return self.add_inbound(key, protocol)

    def addresses(self):
        with sa.orm.Session(self.engine) as db:
            return {
                (row.inbound_id // 1000, db.get(Account, row.account_id).email): (
                    row.address
                )
                for row in db.query(InboundAddress)
            }

    def assert_no_error(self, logs):
        self.assertNotIn("not saved", "".join(logs.output))


class SaveTest(AddressCase):
    def setUp(self):
        super().setUp()
        self.inbound = self.tunnel()

    def save(self, *clients):
        with self.assertLogs("uvicorn.default") as logs:
            accounts.logger.warning("one line at least")
            save_addresses(self.db, self.inbound, list(clients))
        self.assertFalse(self.db.in_transaction())
        return logs

    def test_what_counts_as_an_address(self):
        v6 = "2001:db8:1111:2222:3333:4444:5555:{}/128"
        for value, expected in (
            (["10.0.0.2/32"], "10.0.0.2/32"),
            (["10.0.0.2"], "10.0.0.2/32"),
            ("10.0.0.2/32, fd00::2/128", "10.0.0.2/32,fd00::2/128"),
            (["fd00::2"], "fd00::2/128"),
            (["0.0.0.0/0", "::/0", "10.0.0.2/24", "10.0.0.3/32"], "10.0.0.3/32"),
            (["0.0.0.0", "::"], None),
            (["fe80::1%a\nb/128", "fe80::1%x", "10.0.0.2/32\nPostUp"], None),
            ([5, None, {}, ["10.0.0.2"], "", "x", "10.0.0.2/33"], None),
            (
                [f"10.0.1.{n}/32" for n in range(200)],
                "10.0.1.0/32,10.0.1.1/32,10.0.1.2/32,10.0.1.3/32",
            ),
            # four of these do not fit into the column, three just do
            (
                [v6.format(n) for n in range(6661, 6667)],
                ",".join(v6.format(n) for n in (6661, 6662, 6663)),
            ),
            (["10.0.0.2", "10.0.0.2/32", " 10.0.0.2 "], "10.0.0.2/32"),
            ("110.0.0.2,10.0.0.2", "110.0.0.2/32,10.0.0.2/32"),
            # the same ones do not count toward the four
            (
                ["10.0.0.1"] * 4 + [f"10.0.0.{n}" for n in (2, 3, 4)],
                "10.0.0.1/32,10.0.0.2/32,10.0.0.3/32,10.0.0.4/32",
            ),
            # only the first 16 are read
            (["x"] * 15 + ["10.0.0.2", "10.0.0.3"], "10.0.0.2/32"),
            ("x," * 15 + "10.0.0.2,10.0.0.3", "10.0.0.2/32"),
            (["x"] * 16 + ["10.0.0.2"], None),
            ("x," * 16 + "10.0.0.2", None),
            (None, None),
            (5, None),
            ({"a": 1}, None),
        ):
            with self.subTest(value=str(value)[:60]):
                self.save({"email": "1_bob", "allowedIPs": ["192.0.2.1"]})
                logs = self.save({"email": "1_bob", "allowedIPs": value})
                self.assert_no_error(logs)
                self.assertEqual(
                    self.addresses(), {(1, "bob"): expected} if expected else {}
                )
                self.assertLessEqual(len(expected or ""), 128)

    def test_only_the_client_of_this_inbound_and_zone(self):
        self.elsewhere(Account, self.eve.id, host_zone_id=2)
        others = ("bob", "2_bob", "1_BOB", "1_eve", "1_gone", "", None, 5, ["1_bob"])
        logs = self.save(
            *({"email": email, "allowedIPs": [ADDRESS]} for email in others),
            "text",
            None,
            {"allowedIPs": [ADDRESS]},
        )
        self.assertEqual(self.addresses(), {})
        self.assert_no_error(logs)

    def test_it_writes_only_what_changed(self):
        bob = {"email": "1_bob", "allowedIPs": [ADDRESS]}
        eve = {"email": "1_eve", "allowedIPs": ["10.0.0.3/32"]}
        self.save(bob, eve)
        self.changes.clear()
        self.save(eve, bob)
        self.assertEqual(self.changes, [])
        # eve is gone, and bob came back with her address
        self.save({**bob, "allowedIPs": ["10.0.0.3/32"]})
        self.assertEqual(self.addresses(), {(1, "bob"): "10.0.0.3/32"})
        self.assertEqual(len(self.changes), 2)

    def test_an_account_that_is_deleted_meanwhile(self):
        def delete(table):
            if table == "account":
                # locked before any address, as when a customer is deleted
                self.assertEqual(self.changes, [])
                with sa.orm.Session(self.engine) as other:
                    for model, key in (
                        (InboundAddress, InboundAddress.account_id),
                        (Account, Account.id),
                    ):
                        other.query(model).filter(key == self.eve.id).delete()
                    other.commit()

        self.add_account("carl")
        self.save(
            {"email": "1_bob", "allowedIPs": [ADDRESS]},
            {"email": "1_eve", "allowedIPs": ["10.0.0.9/32"]},
        )
        self.changes.clear()
        locks = record_locks(self, delete)
        logs = self.save(
            *(
                {"email": f"1_{name}", "allowedIPs": [f"10.0.0.{n}/32"]}
                for n, name in enumerate(("eve", "carl", "bob"), 3)
            )
        )
        self.assert_no_error(logs)
        self.assertEqual(
            self.addresses(), {(1, "bob"): "10.0.0.5/32", (1, "carl"): "10.0.0.4/32"}
        )
        self.assertEqual(
            locks,
            [
                ("inbound", "FOR UPDATE"),
                ("account", "ORDER BY account.id FOR KEY SHARE"),
            ],
        )

    def test_an_inbound_that_was_edited_or_deleted_meanwhile(self):
        for change in ({"key": 9}, {"host_id": 2}):
            self.elsewhere(Inbound, 1000, **change)
            self.save({"email": "1_bob", "allowedIPs": [ADDRESS]})
            self.assertEqual(self.addresses(), {})
            self.elsewhere(Inbound, 1000, key=1, host_id=1)
        self.db.expunge_all()
        self.db.query(Inbound).delete()
        self.db.commit()
        self.assert_no_error(self.save({"email": "1_bob", "allowedIPs": [ADDRESS]}))
        self.assertEqual(self.addresses(), {})

    def test_a_new_id_in_x_ui_forgets_them(self):
        self.save({"email": "1_bob", "allowedIPs": [ADDRESS]})
        values = dict(remark="in", host_id=1, enable=True, id=1000, type="vless")
        update_inbound(self.db, self.inbound, InboundModify(key=1, **values))
        self.assertEqual(len(self.addresses()), 1)
        update_inbound(self.db, self.inbound, InboundModify(key=8, **values))
        self.assertEqual(self.addresses(), {})

    def test_deleting_what_they_belong_to(self):
        InboundConfig.__table__.create(self.engine)
        self.db.execute(sa.text("PRAGMA foreign_keys=ON"))
        user = User(username="carl", hashed_password="x")
        self.db.add(user)
        self.db.commit()
        self.add_account("carl", user_id=user.id)
        other = self.tunnel(2)
        clients = [
            {"email": f"{key}_{name}", "allowedIPs": [ADDRESS]}
            for key in (1, 2)
            for name in ("bob", "eve", "carl")
        ]
        self.save(*clients)
        save_addresses(self.db, other, clients)
        self.assertEqual(len(self.addresses()), 6)
        remove_account(self.db, self.bob)
        self.assertEqual(len(self.addresses()), 4)
        locks = record_locks(self)
        remove_user(self.db, user)
        self.assertEqual(locks, [("inbound", "ORDER BY inbound.id FOR UPDATE")])
        self.assertEqual(set(self.addresses()), {(1, "eve"), (2, "eve")})
        remove_inbound(self.db, self.inbound)
        self.db.commit()
        self.assertEqual(set(self.addresses()), {(2, "eve")})
        self.db.expire_all()
        remove_host(self.db, self.db.get(Host, 1))
        self.assertEqual(self.addresses(), {})


class JobsTest(AddressCase):
    def run_jobs(self, *jobs):
        self.xui.calls.clear()
        with self.assertLogs("uvicorn.default", "DEBUG") as logs:
            for job in jobs or (
                account_jobs.sync_new_accounts,
                account_jobs.clean_up_inbounds,
            ):
                job()
        self.logs = "".join(logs.output)
        self.assertNotIn("10.0.0.", self.logs)
        return [name for name in self.xui.names() if name != "get_inbound"]

    def test_saved_by_both_jobs_and_then_nothing_changes(self):
        for protocol in TUNNELS:
            for job in (account_jobs.sync_new_accounts, account_jobs.clean_up_inbounds):
                with self.subTest(protocol, job=job.__name__):
                    self.db.expunge_all()
                    for model in (InboundAddress, Inbound):
                        self.db.query(model).delete()
                    self.db.commit()
                    self.xui.inbounds.clear()
                    self.tunnel(1, protocol)
                    self.run_jobs(account_jobs.sync_new_accounts)
                    self.assertEqual(self.addresses(), {})
                    self.assertEqual(self.run_jobs(job), [])
                    self.assertEqual(
                        self.addresses(),
                        {(1, "bob"): "10.0.0.2/32", (1, "eve"): "10.0.0.3/32"},
                    )
                    self.changes.clear()
                    self.assertEqual(self.run_jobs(), [])
                    self.assertEqual(self.changes, [])

    def test_other_types_have_none(self):
        self.tunnel(1, "trojan")
        self.xui.add(1, "1_bob", password=self.bob.uuid, allowedIPs=[ADDRESS])
        self.run_jobs()
        self.assertEqual(self.addresses(), {})

    def test_a_replaced_link_keeps_the_address(self):
        self.tunnel()
        self.run_jobs()
        before = self.addresses()
        self.elsewhere(Account, self.bob.id, uuid=UUID)
        self.assertEqual(self.run_jobs(), ["update"])
        self.assertEqual(self.run_jobs(), [])
        self.assertEqual(self.addresses(), before)

    def test_a_freed_address_for_another_customer(self):
        self.tunnel()
        self.run_jobs()
        self.xui.inbounds[1].clear()
        self.elsewhere(Account, self.bob.id, enable=False)
        self.run_jobs(account_jobs.sync_new_accounts)
        self.assertEqual(self.addresses(), {})
        self.run_jobs(account_jobs.sync_new_accounts)
        self.assertEqual(self.addresses(), {(1, "eve"): "10.0.0.2/32"})
        self.elsewhere(Account, self.bob.id, enable=True)
        for _ in range(2):
            self.run_jobs(account_jobs.sync_new_accounts)
        self.assertEqual(
            self.addresses(), {(1, "eve"): "10.0.0.2/32", (1, "bob"): "10.0.0.3/32"}
        )

    def test_a_reply_that_says_nothing_keeps_them(self):
        self.tunnel()
        self.run_jobs()
        before = self.addresses()
        self.assertEqual(len(before), 2)
        for patcher in (
            patch.dict(self.xui.changes, {1: {"settings": None}}),
            patch.dict(self.xui.changes, {1: {"settings": "{pl4nted"}}),
            patch.dict(self.xui.changes, {1: {"id": 7}}),
            patch.object(refresh, "settings_of", side_effect=ValueError),
        ):
            clients = {name: dict(c) for name, c in self.xui.inbounds[1].items()}
            self.xui.client("1_bob")["allowedIPs"] = ["10.0.0.99/32"]
            for job in (account_jobs.sync_new_accounts, account_jobs.clean_up_inbounds):
                with patcher:
                    self.run_jobs(job)
                self.assertEqual(self.addresses(), before)
            self.xui.inbounds[1] = clients

    def test_an_error_does_not_stop_the_accounts(self):
        self.tunnel()
        self.run_jobs(account_jobs.sync_new_accounts)
        self.add_account("ann")
        self.xui.client("1_bob")["enable"] = False

        def fail(conn, cursor, statement, *rest):
            if "FROM inbound_address" in statement:
                raise RuntimeError("pl4nted")

        sa.event.listen(self.engine, "before_cursor_execute", fail)
        self.assertEqual(self.run_jobs(), ["add", "enable"])
        self.assertEqual(self.logs.count("were not saved: RuntimeError"), 2)
        self.assertNotIn("pl4nted", self.logs)
        sa.event.remove(self.engine, "before_cursor_execute", fail)
        self.assertEqual(self.run_jobs(), [])
        self.assertEqual(len(self.addresses()), 3)


def params(kind="wireguard", **changes):
    name = "public_key" if kind == "wireguard" else "publicKey"
    return {
        "protocol": kind,
        "enable": True,
        "internal_only": False,
        "address": None,
        "port": 51820,
        "network": None,
        "security": "none",
        "settings": {name: SERVER_KEY, **changes.pop("settings", {})},
        **changes,
    }


def link(
    values, own=Own(), tunnel_address=ADDRESS, name="My link", host="h.example.com"
):
    return write(
        values,
        own,
        host_address=host,
        uuid=UUID,
        email="7_bob",
        flow=None,
        name=name,
        tunnel_address=tunnel_address,
    )


def config(text):
    assert text.startswith("vpn://") and "=" not in text
    text = text[len("vpn://") :]
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4)).decode().split("\n")


class WriterTest(unittest.TestCase):
    def refused(self, values, **options):
        with self.assertRaises(NoLink) as raised:
            link(values, **options)
        return str(raised.exception)

    def test_wireguard(self):
        found = link(
            params(
                settings={"mtu": 1400, "dns": "192.0.2.53, 192.0.2.54"},
                finalmask={"udp": [{"type": "salamander", "settings": {}}]},
            ),
            tunnel_address="10.0.0.2/32,fd00::2/128",
        )
        user = KEY.replace("/", "%2F").replace("+", "%2B").replace("=", "%3D")
        server_key = SERVER_KEY.replace("=", "%3D")
        self.assertEqual(
            found,
            f"wireguard://{user}@h.example.com:51820"
            "?address=10.0.0.2%2F32%2Cfd00%3A%3A2%2F128&dns=192.0.2.53%2C+192.0.2.54"
            "&fm=%7B%22udp%22%3A%5B%7B%22settings%22%3A%7B%7D%2C%22type%22%3A"
            "%22salamander%22%7D%5D%7D"
            f"&mtu=1400&publickey={server_key}#My%20link",
        )
        self.assertEqual(
            link(params(), Own(address="2001:db8::1", port=5)),
            f"wireguard://{user}@[2001:db8::1]:5?address=10.0.0.2%2F32"
            f"&publickey={server_key}#My%20link",
        )

    def test_amneziawg_with_nothing_set(self):
        self.assertEqual(
            config(link(params("amneziawg"), tunnel_address=f"{ADDRESS},fd00::2/128")),
            [
                "[Interface]",
                f"PrivateKey = {KEY}",
                "Address = 10.0.0.2/32, fd00::2/128",
                "MTU = 1420",
                "Jc = 0",
                "Jmin = 0",
                "Jmax = 0",
                "S1 = 0",
                "S2 = 0",
                "H1 = 1",
                "H2 = 2",
                "H3 = 3",
                "H4 = 4",
                "",
                "# My link",
                "[Peer]",
                f"PublicKey = {SERVER_KEY}",
                "AllowedIPs = 0.0.0.0/0, ::/0",
                "Endpoint = h.example.com:51820",
            ],
        )

    def test_amneziawg_with_everything_set(self):
        settings = {
            "mtu": 1300,
            "secondaryDns": "192.0.2.54",
            **dict(jc=3, jmin=11, jmax=22, s1=33, s2=44, s3=5, s4=6),
            **dict(h1="7-8", h2=" ", h3="9", h4="10"),
            **{f"i{n}": f"<r {n}>" for n in range(1, 6)},
            "headerProtectionKey": "hpk",
            "contentPaddingAddition": "1-2",
            "rekeyAfterTime": "3-4",
            "rekeyTimeout": "5",
            "rejectAfterTime": "6",
            "keepaliveTimeout": "7",
            "maxHandshakeAttempts": "8",
            "randomTrailers": True,
            "disableCookies": True,
            "clientAllowedIPs": " 198.51.100.0/24 ",
        }
        lines = config(
            link(params("amneziawg", settings=settings), Own(address="[2001:db8::1]"))
        )
        self.assertEqual(
            lines[3:],
            "DNS = 192.0.2.54|MTU = 1300|Jc = 3|Jmin = 11|Jmax = 22|S1 = 33|S2 = 44|"
            "S3 = 5|S4 = 6|H1 = 7-8|H2 = 2|H3 = 9|H4 = 10|I1 = <r 1>|I2 = <r 2>|"
            "I3 = <r 3>|I4 = <r 4>|I5 = <r 5>|HeaderProtectionKey = hpk|"
            "ContentPaddingAddition = 1-2|RekeyAfterTime = 3-4|RekeyTimeout = 5|"
            "RejectAfterTime = 6|KeepaliveTimeout = 7|MaxHandshakeAttempts = 8|"
            f"RandomTrailers = on|DisableCookies = on||# My link|[Peer]|"
            f"PublicKey = {SERVER_KEY}|AllowedIPs = 198.51.100.0/24|"
            "Endpoint = [2001:db8::1]:51820".split("|"),
        )

    def test_the_mtu_of_amneziawg(self):
        for settings, mtu in (
            ({}, 1420),
            ({"s4": 16}, 1404),
            ({"s4": 500}, 1280),
            ({"s4": -5}, 1420),
            ({"mtu": 0, "s4": 20}, 1400),
            ({"mtu": 1000, "s4": 20}, 1000),
            ({"mtu": 70000}, 65535),
        ):
            with self.subTest(settings):
                lines = config(link(params("amneziawg", settings=settings)))
                self.assertIn(f"MTU = {mtu}", lines)

    def test_what_is_missing(self):
        for kind in TUNNELS:
            values = params(kind)
            for address in (None, ""):
                self.assertEqual(
                    self.refused(values, tunnel_address=address),
                    "x-ui has not given this customer an address yet.",
                )
            self.assertEqual(
                self.refused({**values, "settings": {}}),
                "The server's public key is missing.",
            )
            found = defaults(values, "h.example.com")
            self.assertEqual((found.network, found.security), (kind, "none"))

    def test_a_new_line_anywhere_gives_no_link(self):
        attack = "x{}[Interface]{}PostUp = id"
        texts = (
            "primaryDns secondaryDns clientAllowedIPs h1 h2 h3 h4 i1 i2 i3 i4 i5 "
            "headerProtectionKey contentPaddingAddition rekeyAfterTime rekeyTimeout "
            "rejectAfterTime keepaliveTimeout maxHandshakeAttempts publicKey"
        ).split()
        for char in "\n\r\x00\t\x0b\x0c\x1c\x7f\x85\u2028\u2029\ud800":
            bad = attack.format(char, char)
            for name in texts:
                with self.subTest(char=ascii(char), name=name):
                    self.refused(params("amneziawg", settings={name: bad}))
            for options in (
                {"name": bad},
                {"host": bad},
                {"own": Own(address=bad)},
                {"tunnel_address": bad},
            ):
                with self.subTest(char=ascii(char), options=[*options]):
                    self.refused(params("amneziawg"), **options)
            for options in (
                {"name": bad},
                {"host": bad},
                {"own": Own(address=bad)},
                {"tunnel_address": bad},
            ):
                with self.subTest("wireguard", char=ascii(char), options=[*options]):
                    self.refused(params(), **options)
            for name in ("dns", "public_key"):
                with self.subTest("wireguard", char=ascii(char), name=name):
                    self.refused(params(settings={name: bad}))


class SubscriptionTest(FollowingCase):
    def setUp(self):
        super().setUp()
        self.add()
        self.tunnels = {}
        for key, kind in enumerate(TUNNELS, 2):
            inbound = self.add_inbound(key, remark=kind, settings=params(kind))
            self.db.add(InboundLink(inbound_id=inbound.id, pinned=False, enable=True))
            self.tunnels[kind] = inbound.id
        self.db.commit()
        self.account_id = self.db.query(Account.id).scalar()
        self.queries = []
        sa.event.listen(self.engine, "before_cursor_execute", self.count)

    def count(self, conn, cursor, statement, *rest):
        if "FROM inbound_address" in statement:
            self.queries.append(statement)

    def give(self, kind, address=ADDRESS):
        self.db.add(
            InboundAddress(
                account_id=self.account_id,
                inbound_id=self.tunnels[kind],
                address=address,
            )
        )
        self.db.commit()

    def schemes(self):
        self.queries.clear()
        return [found.split("://")[0] for found in self.links()]

    def test_a_missing_address_costs_only_its_link(self):
        with self.assertLogs("uvicorn.default", "WARNING") as logs:
            self.assertEqual(self.schemes(), ["vless"])
        self.assertEqual(len(logs.output), 2)
        self.give("wireguard")
        with self.assertLogs("uvicorn.default", "WARNING"):
            self.assertEqual(self.schemes(), ["vless", "wireguard"])
        self.give("amneziawg", "10.0.0.9/32")
        self.assertEqual(self.schemes(), ["vless", "vpn", "wireguard"])
        self.assertEqual(len(self.queries), 1)
        _, awg, wireguard = self.links()
        self.assertIn("Address = 10.0.0.9/32", config(awg))
        parts = urlsplit(wireguard)
        self.assertEqual(unquote(parts.username), KEY)
        self.assertEqual(parse_qs(parts.query)["address"], [ADDRESS])
        self.assertEqual(
            address_of(self.db, self.account_id),
            {
                self.tunnels["wireguard"]: ADDRESS,
                self.tunnels["amneziawg"]: "10.0.0.9/32",
            },
        )

    def test_a_zone_without_tunnels_asks_nothing(self):
        for id_ in self.tunnels.values():
            self.db.delete(self.db.get(Inbound, id_))
        self.db.commit()
        self.assertEqual(self.schemes(), ["vless"])
        self.assertEqual(self.queries, [])

    def test_an_asked_address_cannot_add_a_line(self):
        self.give("amneziawg")
        with self.assertLogs("uvicorn.default", "WARNING"):
            found = self.links(address="a.example.com\n[Interface]\nPostUp = id")
        self.assertEqual(found, [])

    def test_the_form_shows_an_example_and_no_problem(self):
        for kind, id_ in self.tunnels.items():
            (row,) = self.db.get(Inbound, id_).links
            self.assertIsNone(row.problem)
            shown = (
                config(row.preview) if kind == "amneziawg" else [unquote(row.preview)]
            )
            self.assertIn(PREVIEW_TUNNEL_ADDRESS, "".join(shown))

    def test_the_switch_shows_an_example(self):
        inbound = self.db.get(Inbound, self.tunnels["wireguard"])
        old = self.add_link(inbound, remark="Old")
        found = switch.preview(old)
        self.assertIsNone(found["problem"])
        self.assertTrue(found["new"].startswith("wireguard://"))
        self.assertNotIn("network", found["kept"])


if __name__ == "__main__":
    unittest.main()
