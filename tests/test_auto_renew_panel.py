"""Automatic renewal: what an operator sees and does."""

import unittest
from unittest.mock import patch

from fastapi import HTTPException

from src.accounts import router
from src.accounts.schemas import AccountModify, AccountResponse
from src.activity.models import ActivityLog
from src.commerce import auto_renew
from src.commerce import router as commerce_router
from src.commerce import service as commerce_service
from src.commerce.schemas import ServiceModify
from src.config_setting.service import set_setting
from src.notification.models import Notification
from tests.test_auto_renew import AutoRenewCase


class AutoRenewPanelTest(AutoRenewCase):
    def turn_off(self):
        return router.turn_off_auto_renew(self.account.id, db=self.db, admin=None)

    def setting(self):
        self.db.refresh(self.account)
        return (self.account.auto_renew_service_id, self.account.auto_renew_price)

    def sent(self):
        return [row.message for row in self.db.query(Notification)]

    def test_an_operator_turns_it_off_and_the_customer_is_told_once(self):
        self.on(self.account)
        self.account.service_title = "<Home>"
        self.db.commit()
        modified = self.account.modified_at
        self.turn_off()
        self.turn_off()
        self.assertEqual(self.setting(), (None, None))
        self.assertEqual(self.account.modified_at, modified)
        records = self.db.query(ActivityLog).filter(
            ActivityLog.action == "account.auto_renew_off"
        )
        self.assertEqual([r.details["reason"] for r in records], ["operator"])
        self.assertEqual(
            self.sent(),
            [
                "ℹ️ تمدید خودکار سرویس &lt;Home&gt; شما توسط پشتیبانی خاموش شد.",
            ],
        )

    def test_a_message_that_fails_keeps_it_off(self):
        self.on(self.account)
        with patch.object(router, "create_notification", side_effect=RuntimeError):
            answer = self.turn_off()
        self.assertIsNone(AccountResponse.from_orm(answer).auto_renew_service_id)
        self.assertEqual(self.setting(), (None, None))

    def test_an_unknown_account_is_404(self):
        with self.assertRaises(HTTPException) as ctx:
            router.turn_off_auto_renew(999, db=self.db, admin=None)
        self.assertEqual(ctx.exception.status_code, 404)

    def test_the_account_shows_it(self):
        self.on(self.account)
        shown = AccountResponse.from_orm(self.account)
        self.assertEqual(
            (shown.auto_renew_service_id, shown.auto_renew_price), (self.gold.id, 400)
        )

    def test_saving_the_account_never_changes_it(self):
        self.on(self.account)
        for sent in (None, 99):
            body = {
                "id": self.account.id,
                "user_id": self.user.id,
                "host_zone_id": 1,
                "uuid": self.account.uuid,
                "email": self.account.email,
                "enable": True,
                "data_limit": 0,
                "auto_renew_service_id": sent,
                "auto_renew_price": sent,
            }
            router.modify_account(
                self.account.id, AccountModify(**body), db=self.db, admin=None
            )
            self.assertEqual(self.setting(), (self.gold.id, 400), sent)

    # ---- an operator edits the package -----------------------------------

    def edit_package(self, before, after):
        """`before` is what the package had when the customer agreed to it."""
        for name, value in before.items():
            setattr(self.gold, name, value)
        self.on(self.account)
        fields = ("name", "duration", "data_limit", "ip_limit", "price", "discount")
        body = {name: getattr(self.gold, name) for name in fields}
        for name in ("duration", "data_limit"):
            body[name] = body[name] or 0  # NULL in old rows
        body.update(after, host_zone_ids=[])
        return commerce_router.modify_service(
            self.gold.id, ServiceModify(**body), db=self.db, admin=None
        )

    def test_a_smaller_package_turns_it_off_and_tells_the_customer(self):
        self.gold.name = "<Gold>"
        self.account.service_title = "<Home>"
        self.db.commit()
        modified = self.account.modified_at
        for n, (before, after) in enumerate(
            (
                ({"duration": 30}, {"duration": 20}),
                ({"duration": 30}, {"duration": 0}),  # it would end at once
                ({"data_limit": 100}, {"data_limit": 50, "duration": 90}),
                ({"data_limit": None}, {"data_limit": 50}),
                ({"ip_limit": 2}, {"ip_limit": 1}),
                ({"ip_limit": 0}, {"ip_limit": 5}),
            ),
            1,
        ):
            with self.subTest(before=before, after=after):
                self.edit_package(before, after)
                self.assertEqual(self.setting(), (None, None))
                self.assertEqual(self.account.modified_at, modified)
                rows = self.db.query(ActivityLog).filter(
                    ActivityLog.action == "account.auto_renew_off"
                )
                self.assertEqual(
                    [r.details for r in rows], [{"reason": "package smaller"}] * n
                )
                self.assertEqual(len(self.sent()), n)
                for part in ("&lt;Gold&gt;", "&lt;Home&gt;"):
                    self.assertIn(part, self.sent()[-1])
                # a purchase just before the edit may have taken money
                self.assertNotIn("مبلغی کم نشده", self.sent()[-1])

    def test_with_the_switch_off_a_smaller_package_sends_nothing(self):
        set_setting(self.db, auto_renew.SETTING, 0)
        self.edit_package({}, {"duration": 1})
        self.assertEqual(self.setting(), (None, None))
        rows = self.db.query(ActivityLog).filter(
            ActivityLog.action == "account.auto_renew_off"
        )
        self.assertEqual([r.details for r in rows], [{"reason": "package smaller"}])
        self.assertEqual(self.sent(), [])

    def test_a_package_that_is_not_smaller_keeps_it_on(self):
        for before, after in (
            ({"duration": 30}, {"duration": 60}),
            ({"duration": 0}, {"duration": 30}),
            ({"duration": None}, {"duration": 0}),
            ({"data_limit": 100}, {"data_limit": 0}),
            ({"data_limit": None}, {"data_limit": 0}),
            ({"ip_limit": 1}, {"ip_limit": None}),
            ({}, {"name": "Platinum", "price": 900}),
        ):
            with self.subTest(before=before, after=after):
                self.edit_package(before, after)
                self.assertEqual(self.setting(), (self.gold.id, 400))
        self.assertEqual(self.sent(), [])

    def test_a_smaller_package_changes_only_its_own_customers(self):
        other = self.make_account("other")
        other.auto_renew_service_id, other.auto_renew_price = self.silver.id, 300
        self.make_account("none")
        self.edit_package({}, {"duration": 1})
        self.db.refresh(other)
        self.assertEqual(other.auto_renew_service_id, self.silver.id)
        self.assertEqual(len(self.sent()), 1)

    def test_the_smaller_package_and_the_turn_off_are_saved_together(self):
        with patch.object(
            commerce_service, "_record_service", side_effect=RuntimeError
        ):
            with self.assertRaises(RuntimeError):
                self.edit_package({}, {"duration": 1})
        self.db.rollback()
        self.assertEqual(self.setting(), (self.gold.id, 400))

    def test_a_message_that_fails_keeps_the_edit(self):
        self.on(self.make_account("second"))
        with patch.object(
            commerce_service, "create_notification", side_effect=RuntimeError
        ) as told:
            answer = self.edit_package({}, {"duration": 1})
        self.assertEqual((answer.duration, told.call_count), (1, 2))
        self.assertEqual(self.setting(), (None, None))


if __name__ == "__main__":
    unittest.main()
