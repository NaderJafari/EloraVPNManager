"""Automatic renewal: what an operator sees and does."""

import unittest
from unittest.mock import patch

from fastapi import HTTPException

from src.accounts import router
from src.accounts.schemas import AccountModify, AccountResponse
from src.activity.models import ActivityLog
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


if __name__ == "__main__":
    unittest.main()
