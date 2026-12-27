"""Rows are locked in one order everywhere: host, inbounds by id, links, addresses,
accounts. SQLite has no row locks, so these tests read what PostgreSQL would get."""

import re
import unittest

from sqlalchemy import event
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import Session

import src.inbounds.router as router
from src.inbounds import switch
from src.inbounds.models import Inbound, InboundLink
from tests.test_following_links import FollowingCase
from tests.test_host_save import SaveCase


def record_locks(case, when=lambda table: None):
    """The locking queries from now on, as (table, all from ORDER BY or FOR on)."""
    found = []

    def note(state):
        if getattr(state.statement, "_for_update_arg", None) is not None:
            sql = str(state.statement.compile(dialect=postgresql.dialect()))
            table = re.search(r"\nFROM (\w+)", sql)[1]
            tail = re.search(r"(ORDER BY [^)]*?)?\s*(?:LIMIT \S+)?\s*(FOR .*)$", sql)
            when(table)
            found.append((table, " ".join(filter(None, tail.groups())).strip()))

    event.listen(Session, "do_orm_execute", note)
    case.addCleanup(event.remove, Session, "do_orm_execute", note)
    return found


BY_ID = ("inbound", "ORDER BY inbound.id FOR UPDATE")


class HostTest(SaveCase):
    def setUp(self):
        super().setUp()
        for key in (1, 2, 3):
            self.add_server_inbound(key)
        self.locks = record_locks(self)

    def test_deleting_an_inbound(self):
        self.call("DELETE", "/inbounds/1000")
        self.assertEqual(self.locks[-2:], [("host", "FOR UPDATE"), BY_ID])

    def test_deleting_a_host(self):
        self.call("DELETE", "/hosts/1")
        self.assertEqual(self.locks[-2:], [("host", "FOR UPDATE"), BY_ID])
        self.assertEqual(self.count(Inbound), 0)

    def test_saving_a_host_locks_all_its_inbounds_before_it_removes_some(self):
        self.edit_host(removed_inbounds=[3000, 1000])
        self.assertEqual(self.ids(), [2000])
        self.assertEqual(self.locks[-4:], [("host", "FOR UPDATE"), *[BY_ID] * 3])


class LinkTest(FollowingCase):
    def test_an_edit_of_a_link(self):
        link = self.add()
        locks = record_locks(self)
        values = {"inbound_id": self.inbound.id, "remark": "New"}
        router.modify_link(link.id, values, db=self.db, admin=None)
        self.assertEqual(
            locks, [("inbound", "FOR UPDATE"), ("inbound_link", "FOR UPDATE")]
        )

    def test_a_switch(self):
        link = self.add_link(self.inbound, address="a.example.com")
        shown = {link.id: switch.preview(link)["new"]}
        locks = record_locks(self)
        self.assertTrue(switch.switch(self.db, shown))
        last = "ORDER BY inbound_link.id FOR UPDATE OF inbound_link"
        self.assertEqual(locks, [BY_ID, ("inbound_link", last)])

    def test_a_link_that_moves_before_the_switch_locks_it(self):
        other = self.add_inbound(
            2, remark=self.inbound.remark, settings=self.inbound.settings
        )
        link = self.add_link(self.inbound, address="a.example.com")
        shown = {link.id: switch.preview(link)["new"]}

        def move(table):
            if table == "inbound_link":
                with Session(self.engine) as db:
                    db.query(InboundLink).update({"inbound_id": other.id})
                    db.commit()

        record_locks(self, move)
        self.assertFalse(switch.switch(self.db, shown))
        self.db.expire_all()
        self.assertEqual((link.pinned, link.inbound_id), (True, other.id))


del FollowingCase, SaveCase

if __name__ == "__main__":
    unittest.main()
