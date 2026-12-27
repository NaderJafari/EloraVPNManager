"""HTTP and Mixed, where everybody uses one account, and Tunnel and TUN, without links.

CI runs MigrationTest on PostgreSQL too, with MIGRATION_TEST_URL.
"""

import os
import unittest
from datetime import datetime, timedelta
from unittest.mock import patch

import sqlalchemy as sa
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from fastapi import HTTPException
from sqlalchemy.orm import Session

import src.inbounds.router as router
import src.inbounds.service as service
from src.accounts.models import Account
from src.activity.models import ActivityLog
from src.hosts.models import Host
from src.inbounds import accounts, switch
from src.inbounds.keys import SHARED_TYPES, has_accounts
from src.inbounds.models import Inbound, InboundLink
from src.inbounds.refresh import apply_reply
from src.inbounds.remote import read_inbound
from src.inbounds.schemas import InboundLinkCreate, SwitchRequest
from src.inbounds.writer import NoLink, Own, write
from tests.test_following_links import READ, FollowingCase
from tests.test_host_save import SaveCase as HostSaveCase
from tests.test_host_save import picked
from tests.test_inbound_refresh import reply

ACCOUNT = {"sign_in": True, "user": "us:er", "password": "p@/#ss"}
SHARED = {
    **{name: READ[name] for name in ("enable", "internal_only", "address", "port")},
    "protocol": "http",
    "network": None,
    "security": "none",
    "settings": ACCOUNT,
}
LINK = "http://us%3Aer:p%40%2F%23ss@Berlin.example.com:8443#Paris%20WS"
SIGN_IN = {"auth": "password", "accounts": [{"user": "a", "pass": "pl4in"}]}


def remote(key=1, protocol="http", **changes):
    return reply(
        key,
        **{
            "protocol": protocol,
            "settings": SIGN_IN,
            "streamSettings": {},
            **changes,
        },
    )


class MigrationTest(unittest.TestCase):
    def test_following_links_with_the_shared_account_are_hidden(self):
        engine = sa.create_engine(os.environ.get("MIGRATION_TEST_URL", "sqlite://"))
        self.addCleanup(engine.dispose)
        conn = engine.connect()
        self.addCleanup(conn.close)  # rolls back
        meta = sa.MetaData()
        inbound = sa.Table(
            "inbound",
            meta,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("settings", sa.JSON(none_as_null=True)),
        )
        link = sa.Table(
            "inbound_link",
            meta,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("inbound_id", sa.Integer),
            sa.Column("enable", sa.Boolean),
            sa.Column("pinned", sa.Boolean, nullable=False),
        )
        meta.create_all(conn, checkfirst=False)
        saved = [{"protocol": p} for p in ("http", "mixed", "vless", "tun")]
        # the network of an old VLESS inbound, not its type
        saved += [{"protocol": "vless", "network": "http"}, {}, None]
        for id_, settings in enumerate(saved, 1):
            conn.execute(inbound.insert(), {"id": id_, "settings": settings})
            for pinned in (False, True):
                conn.execute(
                    link.insert(),
                    {"inbound_id": id_, "enable": True, "pinned": pinned},
                )

        def shown():
            rows = conn.execute(sa.select(link).where(link.c.enable))
            return {(row.inbound_id, row.pinned) for row in rows}

        before = shown()
        self.assertEqual(len(before), 14)
        scripts = ScriptDirectory.from_config(Config("alembic.ini"))
        revision = scripts.get_revision("e5c9a3f7b1d4").module
        with Operations.context(MigrationContext.configure(conn)):
            revision.upgrade()
            self.assertEqual(before - shown(), {(1, False), (2, False)})
            revision.downgrade()
        self.assertEqual(before - shown(), {(1, False), (2, False)})


class WriterTest(unittest.TestCase):
    def link(self, address="h.example.com", name="a b", **changes):
        return write(
            {**SHARED, **changes},
            Own(),
            host_address=address,
            uuid="u",
            email="1_bob",
            flow=None,
            name=name,
        )

    def test_the_links(self):
        user = "us%3Aer:p%40%2F%23ss@"
        for protocol, scheme in (("http", "http"), ("mixed", "socks5")):
            for settings, sign_in in ((ACCOUNT, user), ({"sign_in": False}, "")):
                self.assertEqual(
                    self.link(protocol=protocol, settings=settings),
                    f"{scheme}://{sign_in}h.example.com:8443#a%20b",
                )
        self.assertIn("@[2001:db8::1]:8443#", self.link("2001:db8::1"))

    def test_no_link(self):
        account = "The inbound has no account to sign in with."
        unsafe = "A value holds a character that no link may have."
        for changes, message in (
            ({"settings": {"sign_in": True}}, account),
            ({"settings": {"sign_in": True, "user": "u"}}, account),
            ({"settings": None}, account),
            ({"security": "tls"}, "Elora cannot write a link for this security."),
            ({"settings": {**ACCOUNT, "password": "a\nb"}}, unsafe),
            ({"name": "a\nb"}, unsafe),
            ({"protocol": "tunnel"}, "This type has no links."),
            ({"protocol": "tun"}, "This type has no links."),
        ):
            for protocol in SHARED_TYPES:
                with self.subTest(changes, protocol=protocol):
                    with self.assertRaises(NoLink) as raised:
                        self.link(**{"protocol": protocol, **changes})
                    self.assertEqual(str(raised.exception), message)

    def test_types_without_accounts(self):
        for protocol in ("http", "mixed", "tunnel", "tun"):
            self.assertFalse(has_accounts({"protocol": protocol}))
        for protocol in ("vless", "wireguard", "new"):
            self.assertTrue(has_accounts({"protocol": protocol}))


class LinkCase(FollowingCase):
    def setUp(self):
        super().setUp()
        self.vless = self.inbound
        self.inbound = self.add_inbound(5, remark="Paris WS", settings=SHARED)

    def add(self, confirm=False, **values):
        link = InboundLinkCreate(**{"inbound_id": self.inbound.id, **values})
        return router.add_link(link, confirm, db=self.db, admin=None)

    def edit(self, link, confirm=False, **values):
        values = {"inbound_id": link.inbound_id, "enable": link.enable, **values}
        return router.modify_link(link.id, values, confirm, db=self.db, admin=None)

    def asks(self, call, *args, **values):
        with self.assertRaises(HTTPException) as raised:
            call(*args, **values)
        self.db.rollback()
        self.assertEqual(raised.exception.status_code, 409)
        self.assertEqual(
            raised.exception.detail,
            {"code": "shared_account", "message": router.SHARED_ACCOUNT},
        )

    def refused(self, call, *args, **values):
        with self.assertRaises(HTTPException) as raised:
            call(*args, **values)
        self.db.rollback()
        self.assertEqual(
            (raised.exception.status_code, raised.exception.detail),
            (400, "This type has no links."),
        )

    def last_details(self):
        row = self.db.query(ActivityLog).order_by(ActivityLog.id.desc()).first()
        self.assertNotIn("p@/#ss", f"{row.summary} {row.details}")
        return row.details


class ConfirmTest(LinkCase):
    def test_a_new_link(self):
        self.asks(self.add)
        self.asks(self.add, develop=True)  # customers can open test links too
        self.assertEqual(self.db.query(InboundLink).count(), 0)
        for develop in (False, True):
            self.add(enable=False, develop=develop)
            self.assertNotIn("shared_account_confirmed", self.last_details())
        self.assertEqual(self.links(develop=True), [])
        self.add(confirm=True)
        self.assertIs(self.last_details()["shared_account_confirmed"], True)
        self.assertEqual(self.links(), [LINK])

    def test_an_edit(self):
        for develop in (False, True):
            link = self.add(enable=False)
            self.edit(link, remark="still hidden", develop=develop)
            self.asks(self.edit, link, enable=True, develop=develop)
            self.assertEqual(self.links(develop=True), [])
            self.edit(link, True, enable=True, develop=develop)
            self.assertIs(self.last_details()["shared_account_confirmed"], True)
            # visible already
            self.edit(link, remark="New name")
            self.assertNotIn("shared_account_confirmed", self.last_details())
            self.assertEqual(self.names(), ["New name"])
            for test in (True, False):
                self.edit(link, remark="New name", develop=test)
                self.assertNotIn("shared_account_confirmed", self.last_details())
            self.edit(link, enable=False)
            self.asks(self.edit, link, enable=True)
            self.db.delete(link)
            self.db.commit()

    def test_a_link_that_moves_to_another_inbound(self):
        link = super().add(inbound_id=self.vless.id)
        self.asks(self.edit, link, inbound_id=self.inbound.id)
        self.edit(link, True, inbound_id=self.inbound.id)
        other = self.add_inbound(6, settings={**SHARED, "protocol": "mixed"})
        self.asks(self.edit, link, inbound_id=other.id)
        self.edit(link, inbound_id=self.vless.id)  # needs no confirmation

    def test_a_link_that_a_job_hid_meanwhile(self):
        link = self.add(confirm=True)
        with Session(self.engine) as job:
            job.query(InboundLink).update({"enable": False})
            job.commit()
        self.asks(self.edit, link, enable=True)

    def between(self, change):
        """Runs `change` in another session just before an edit locks the inbound."""
        lock = service.get_inbound_for_link

        def change_first(db, inbound_id):
            with Session(self.engine) as other:
                change(other)
                other.commit()
            return lock(db, inbound_id)

        patcher = patch.object(service, "get_inbound_for_link", change_first)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_an_edit_that_overlaps_a_switch(self):
        link = self.add_link(self.inbound, address="a.example.com", enable=True)

        def switch_it(other):
            row = other.get(InboundLink, link.id)
            self.assertTrue(switch.switch(other, {row.id: switch.preview(row)["new"]}))

        self.between(switch_it)
        values = dict.fromkeys(("domain", "host", "sni", "path"), "")
        values.update(remark="r", port=1, address="old.example.com", develop=False)
        with self.assertRaises(HTTPException) as raised:
            self.edit(link, enable=True, **values)
        self.db.rollback()
        self.assertEqual(
            (raised.exception.status_code, raised.exception.detail),
            (409, router.LINK_CHANGED),
        )
        self.db.expire_all()
        self.assertEqual(
            (link.pinned, link.enable, link.address), (False, False, "a.example.com")
        )
        self.assertEqual(self.links(develop=True), [])

    def test_a_link_that_is_deleted_during_an_edit(self):
        link = self.add(enable=False)
        self.between(lambda other: other.query(InboundLink).delete())
        with self.assertRaises(HTTPException) as raised:
            self.edit(link, remark="New")
        self.assertEqual(raised.exception.status_code, 404)

    def test_an_inbound_that_is_deleted_during_a_copy(self):
        link = self.add(enable=False)
        self.between(
            lambda other: other.delete(other.get(Inbound, self.inbound.id)),
        )
        with self.assertRaises(HTTPException) as raised:
            router.copy_link(link.id, db=self.db, admin=None)
        self.assertEqual(raised.exception.status_code, 404)

    def test_a_copy_is_hidden(self):
        link = self.add(confirm=True)
        copy = router.copy_link(link.id, db=self.db, admin=None)
        self.assertEqual((copy.enable, copy.develop), (False, True))
        self.last_details()
        self.asks(self.edit, copy, enable=True, develop=False)

    def test_a_switched_link_is_hidden(self):
        link = self.add_link(self.inbound, address="a.example.com", enable=True)
        self.assertTrue(self.links()[0].startswith("vless://"))
        (found,) = router.preview_switch(link.id, None, db=self.db, admin=None)["links"]
        self.assertTrue(found["new"].startswith("http://"))
        body = SwitchRequest(links=[{"id": link.id, "new": found["new"]}])
        router.switch_links(body, db=self.db, admin=None)
        self.assertEqual((link.pinned, link.enable), (False, False))
        self.last_details()
        self.assertEqual(self.links(develop=True), [])

    def test_types_without_links(self):
        for key, protocol in enumerate(("tunnel", "tun"), 7):
            read = {**SHARED, "protocol": protocol, "settings": None}
            inbound = self.add_inbound(key, settings=read)
            self.refused(self.add, inbound_id=inbound.id, enable=False)
            link = super().add(inbound_id=self.vless.id)
            self.refused(self.edit, link, inbound_id=inbound.id)
            # one from before, when Elora did not know the type
            old = InboundLink(inbound_id=inbound.id, pinned=False, enable=True)
            self.db.add(old)
            self.db.commit()
            self.refused(router.copy_link, old.id, db=self.db, admin=None)
            self.assertEqual((old.preview, old.problem), (None, router.NO_LINKS))
            self.edit(old, enable=False)
            self.db.delete(link)
            self.db.commit()
        self.assertEqual(self.links(), [])


class SubscriptionTest(LinkCase):
    def account(self, **values):
        self.db.query(Account).update(
            {"enable": True, "expired_at": None, "data_limit": 0, **values}
        )
        self.db.commit()

    def test_who_gets_the_shared_account(self):
        super().add(inbound_id=self.vless.id)
        self.add(confirm=True)
        self.add(confirm=True, develop=True)
        now = datetime.utcnow()
        day = timedelta(days=1)
        for values, shared in (
            ({}, True),
            ({"expired_at": now + day}, True),
            ({"used_traffic": 9, "data_limit": 10}, True),
            ({"used_traffic": 9, "data_limit": 0}, True),
            ({"enable": False}, False),
            ({"expired_at": now - day}, False),
            ({"used_traffic": 10, "data_limit": 10}, False),
        ):
            with self.subTest(values):
                self.account(**values)
                for develop, count in ((False, 1), (True, 2)):
                    schemes = [
                        link.split(":")[0] for link in self.links(develop=develop)
                    ]
                    self.assertEqual(
                        sorted(schemes), ["http"] * (count * shared) + ["vless"]
                    )


class FirstReadTest(LinkCase):
    def read_again(self, protocol="http"):
        self.db.refresh(self.inbound)
        self.assertTrue(
            apply_reply(self.db, self.inbound, remote(5, protocol, port=8443))
        )
        self.db.expire_all()

    def test_a_type_that_becomes_shared_hides_the_links(self):
        for protocol in SHARED_TYPES:
            for before in (None, READ):
                with self.subTest(protocol, before=bool(before)):
                    self.inbound.settings = before
                    self.inbound.other_protocol = None
                    self.db.commit()
                    link, pinned = super().add(), self.add_link(self.inbound)
                    if before:
                        # paused, with the old type, until the id changes
                        obj = remote(5, protocol)
                        self.assertFalse(apply_reply(self.db, self.inbound, obj))
                        self.inbound.settings = None
                        self.db.commit()
                    self.read_again(protocol)
                    self.assertEqual((link.enable, pinned.enable), (False, True))
                    self.assertEqual(len(self.links()), 1)
                    self.edit(link, True, enable=True)
                    self.read_again(protocol)
                    self.assertTrue(link.enable)  # confirmed
                    self.db.query(InboundLink).delete()
                    self.db.commit()

    def test_a_late_first_read_keeps_a_confirmed_link(self):
        link = self.add(confirm=True)
        with Session(self.engine) as other:
            late = other.get(Inbound, self.inbound.id)
            other.expunge(late)
        late.settings = None  # loaded before another job read it
        self.assertTrue(apply_reply(self.db, late, remote(5)))
        self.db.expire_all()
        self.assertTrue(link.enable)

    def test_another_type_hides_nothing(self):
        self.inbound.settings = None
        self.db.commit()
        link = super().add()
        self.read_again("trojan")
        self.assertTrue(link.enable)


class HostTest(HostSaveCase):
    def test_first_and_copied_links(self):
        self.rows = [
            remote(1),
            remote(2, "mixed"),
            remote(3, "tunnel"),
            remote(4, "tun", settings={}, port=0),
        ]
        for row in self.rows:
            key = row["id"]
            self.add_inbound(key, settings=read_inbound(row).params, remark="Source")
            for values in ({}, {"pinned": False, "remark": "own"}):
                self.db.add(InboundLink(inbound_id=key * 1000, enable=True, **values))
        self.db.commit()
        for copy in (False, True):
            with self.subTest(copy=copy):
                rows = [
                    picked(key, **({"copy_of": key * 1000} if copy else {}))
                    for key in range(1, 5)
                ]
                saved = self.inbounds_of(self.create(*rows)["id"])
                counts = {key: len(row.links) for key, row in saved.items()}
                shared = 2 if copy else 1
                self.assertEqual(counts, {1: shared, 2: shared, 3: 0, 4: 0})
                for row in saved.values():
                    self.assertEqual(
                        [link.enable for link in row.links if link.enable], []
                    )
                self.db.query(InboundLink).filter(
                    InboundLink.inbound_id.not_in((1000, 2000, 3000, 4000))
                ).delete()
                self.db.query(Inbound).filter(Inbound.host_id != 1).delete()
                self.db.query(Host).filter(Host.id != 1).delete()
                self.db.commit()

    def test_a_host_that_moves_hides_the_shared_account(self):
        self.add_inbound(1, "vless")
        for key, protocol in ((2, "http"), (3, "mixed")):
            self.add_inbound(key, protocol)
        for key in (1, 2, 3):
            for pinned in (False, True):
                self.db.add(
                    InboundLink(inbound_id=key * 1000, enable=True, pinned=pinned)
                )
        self.db.commit()

        def hidden():
            with Session(self.engine) as db:
                rows = db.query(InboundLink).filter(InboundLink.enable.is_(False))
                return {(row.inbound_id, row.pinned) for row in rows}

        self.edit_host(name="Renamed")
        self.assertEqual(hidden(), set())
        self.edit_host(password="n3w", domain="moved.example.com")
        self.assertEqual(hidden(), {(2000, False), (3000, False)})


class OffTest(HostSaveCase):
    """With a server that does not answer: there is nothing to do on it."""

    def setUp(self):
        super().setUp()
        self.xui.down = True
        for key, protocol in enumerate(("http", "mixed", "tunnel", "tun"), 1):
            self.add_inbound(key, protocol)
            self.xui.add(key, f"{key}_bob")

    def test_turning_off_ends_at_once(self):
        self.elsewhere(Host, 1, enable=False)
        for id_ in (1000, 2000, 3000, 4000):
            self.switch(False, id_)
        self.add_server_inbound(5, enable=False, accounts_off="pending")
        with self.assertLogs("uvicorn.default"):
            accounts.turn_off_waiting()
        with Session(self.engine) as db:
            states = {row.key: row.accounts_off for row in db.query(Inbound)}
        done = dict.fromkeys((1, 2, 3, 4), "done")
        self.assertEqual(states, {**done, 5: "pending"})
        self.assertEqual(self.xui.names(), [])

    def test_deleting(self):
        self.call("DELETE", "/inbounds/1000")
        self.call("DELETE", "/hosts/1")
        self.assertEqual((self.count(Inbound), self.xui.names()), (0, []))
        self.assertEqual(self.sign_ins, 0)

    def test_a_type_that_was_never_read(self):
        self.xui.down = False
        self.xui.protocols[1] = "tun"
        self.xui.changes[1] = {"settings": {}}
        self.elsewhere(Inbound, 1000, settings=None)
        self.switch(False)
        accounts.turn_off_waiting()
        with Session(self.engine) as db:
            self.assertEqual(db.get(Inbound, 1000).accounts_off, "done")

    def another_type_in_x_ui(self):
        """1 has customers in x-ui now, and 5 had them by its saved type."""
        self.xui.down = False
        self.add_server_inbound(5)
        for key, protocol in ((1, "vless"), (5, "http")):
            self.xui.protocols[key] = protocol
            self.elsewhere(Inbound, key * 1000, other_protocol=protocol)

    def test_turning_off_when_x_ui_has_another_type(self):
        self.another_type_in_x_ui()
        for id_ in (1000, 5000):
            self.switch(False, id_)
        with self.assertLogs("uvicorn.default"):
            accounts.logger.warning("one line at least")
            accounts.turn_off_waiting()
        with Session(self.engine) as db:
            for id_, saved in ((1000, "http"), (5000, "vless")):
                row = db.get(Inbound, id_)
                self.assertEqual((row.accounts_off, row.protocol), ("done", saved))
        self.assertFalse(self.xui.client("1_bob")["enable"])
        self.assertFalse(self.xui.client("5_bob")["enable"])
        self.assertTrue(self.xui.client("2_bob")["enable"])

    def test_deleting_when_x_ui_has_another_type(self):
        self.another_type_in_x_ui()
        self.call("DELETE", "/inbounds/1000")
        self.assertEqual(list(self.xui.inbounds[1]), [])
        self.xui.down = True
        self.elsewhere(Inbound, 2000, other_protocol="vless")
        self.refused("accounts_not_removed", "DELETE", "/inbounds/2000")
        self.assertIn(2000, self.ids())


del FollowingCase, LinkCase, HostSaveCase

if __name__ == "__main__":
    unittest.main()
