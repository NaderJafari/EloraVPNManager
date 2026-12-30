import unittest
from datetime import datetime, timedelta

from sqlalchemy.orm import sessionmaker

from src import messages
from src.commerce import auto_renew
from src.commerce.schemas import OrderStatus
from src.config_setting.service import set_setting
from src.topup import flow, resume
from src.utils.telebot import KeyboardFactory
from tests.test_auto_renew import AutoRenewCase
from tests.topup_db import make_engine


class TestResume(unittest.TestCase):
    def setUp(self):
        engine = make_engine()
        self.addCleanup(engine.dispose)
        self.db = sessionmaker(bind=engine)()
        self.addCleanup(self.db.close)

    def test_survives_the_receipt_step_and_outlives_it(self):
        resume.remember(self.db, 7, service_id=3, account_id=9)
        flow.set_step(self.db, 7, "customer", "UPLOAD_RECEIPT", {"amount": 5})
        flow.clear(self.db, 7, "customer")
        self.assertEqual(resume.buttons(self.db, 7)[0][0].token, "tu:buy:3:9")
        expires = self.db.get(flow.FlowState, (7, "resume")).expires_at
        self.assertGreater(expires, datetime.utcnow() + timedelta(days=6))

    def test_the_last_plan_wins_and_forget_removes_it(self):
        resume.remember(self.db, 7, service_id=3, account_id=9)
        resume.remember(self.db, 7, service_id=4)
        self.assertEqual(resume.buttons(self.db, 7)[0][0].token, "tu:buy:4:0")
        resume.forget(self.db, 7)
        self.assertIsNone(resume.buttons(self.db, 7))
        self.assertIsNone(resume.keyboard(self.db, 7))

    def test_stored_keyboard_becomes_a_telegram_button(self):
        resume.remember(self.db, 7, service_id=3)
        markup = KeyboardFactory.from_json_string(resume.keyboard(self.db, 7))
        self.assertEqual(markup.keyboard[0][0].callback_data, "tu:buy:3:0")


class TestWaitingRenewal(AutoRenewCase):
    def setUp(self):
        super().setUp()
        self.on(self.account)
        self.end(self.account)

    def end(self, account, days=1):
        account.enable = False
        account.expired_at = datetime.utcnow() - timedelta(days=days)
        self.db.commit()

    def buttons(self):
        return resume.buttons(self.db, self.user.telegram_chat_id)

    def token(self, account):
        return f"tu:buy:{self.gold.id}:{account.id}"

    def test_a_topup_from_the_menu_offers_the_waiting_renewal(self):
        button = self.buttons()[0][0]
        self.assertEqual(
            (button.label, button.token),
            (messages.RENEW_SERVICE_BUTTON, self.token(self.account)),
        )

    def test_the_one_that_ended_first_is_offered_also_when_its_data_ran_out(self):
        other = self.make_account("other")
        self.on(other)
        self.end(other, days=2)
        other.expired_at = datetime.utcnow() + timedelta(days=1)
        other.data_limit = other.used_traffic = 10
        self.account.expired_at = datetime.utcnow() + timedelta(days=2)
        self.account.data_limit = self.account.used_traffic = 10
        self.db.commit()
        self.assertEqual(self.buttons()[0][0].token, self.token(other))

    def test_no_button_when_it_does_not_cover_or_a_reserve_exists(self):
        self.user.balance = 399
        self.db.commit()
        self.assertIsNone(self.buttons())
        self.user.balance = 400
        self.db.commit()
        self.assertIsNotNone(self.buttons())
        self.make_package_order(self.gold, status=OrderStatus.paid)
        self.assertIsNone(self.buttons())

    def test_no_button_with_the_switch_off(self):
        set_setting(self.db, auto_renew.SETTING, 0)
        self.assertIsNone(self.buttons())

    def test_no_button_for_a_service_turned_off_or_refunded(self):
        self.account.expired_at = datetime.utcnow() + timedelta(days=5)
        self.account.data_limit = 100
        self.account.used_traffic = 1
        self.db.commit()
        self.assertIsNone(self.buttons())

    def test_no_button_for_a_ban_or_an_active_service(self):
        self.account.disabled_by_ban = True
        self.db.commit()
        self.assertIsNone(self.buttons())
        self.account.disabled_by_ban = False
        self.account.enable = True
        self.db.commit()
        self.assertIsNone(self.buttons())

    def test_a_remembered_plan_wins(self):
        resume.remember(self.db, self.user.telegram_chat_id, service_id=99)
        self.assertEqual(self.buttons()[0][0].token, "tu:buy:99:0")


if __name__ == "__main__":
    unittest.main()
