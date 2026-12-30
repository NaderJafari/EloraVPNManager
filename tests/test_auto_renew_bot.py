"""Automatic renewal in the customer bot: the service page, the three buttons,
the ready message and the cancel question."""

import unittest
from datetime import datetime, timedelta
from types import SimpleNamespace
from unittest.mock import patch

from sqlalchemy.orm import sessionmaker

from src import config, messages
from src.accounts.models import Account
from src.activity.bot import describe
from src.commerce import auto_renew
from src.commerce import service as commerce_service
from src.commerce.schemas import OrderStatus
from src.config_setting.service import set_setting
from src.telegram import utils
from src.telegram.user.keyboard import BotUserKeyboard
from tests import test_discount_bot
from tests.test_auto_renew import AutoRenewCase

HANDLERS = [
    "src.telegram.user.auto_renew_handlers",
    "src.telegram.user.user_handlers",
]


class AutoRenewBotTest(AutoRenewCase):
    def setUp(self):
        super().setUp()
        with patch.object(test_discount_bot, "HANDLERS", HANDLERS):
            loaded = test_discount_bot.load_handlers()
        self.bot, self.filters, (self.pages, self.handlers) = loaded
        self.db.commit()
        # a new session for each call, as in production
        self.new_session = sessionmaker(bind=self.engine)
        for name, value in (("GetDB", self.new_session), ("bot", self.bot)):
            patcher = patch.object(utils, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.other = self.make_user()
        self.db.commit()

    # -- helpers
    def call(self, data, chat=None):
        chat = chat or self.user.telegram_chat_id
        return SimpleNamespace(
            id="c",
            data=data,
            from_user=SimpleNamespace(id=chat),
            message=SimpleNamespace(
                message_id=5, chat=SimpleNamespace(id=chat), content_type="text"
            ),
        )

    def press(self, data, chat=None):
        self.bot.reset_mock()
        name = data.split(":")[0]
        handler = {
            "auto_renew": self.pages.auto_renew_page,
            "auto_renew_ok": self.pages.auto_renew_yes,
            "auto_renew_off": self.pages.auto_renew_no,
            "account_detail": self.handlers.account_detail,
            "cancel_reserve": self.handlers.cancel_reserve_ask,
            "cancel_reserve_ok": self.handlers.cancel_reserve_confirm,
        }[name]
        handler(self.call(data, chat))
        self.bot.answer_callback_query.assert_called_once()

    def text(self):
        return self.bot.edit_message_text.call_args.kwargs["text"]

    def buttons(self):
        markup = self.bot.edit_message_text.call_args.kwargs["reply_markup"]
        return {b.callback_data: b.text for row in markup.keyboard for b in row}

    def alert(self):
        return self.bot.answer_callback_query.call_args.kwargs.get("text")

    def stored(self):
        with self.new_session() as db:
            row = db.get(Account, self.account.id)
            return row.auto_renew_service_id, row.auto_renew_price

    def yes(self, price=400):
        return f"auto_renew_ok:{self.account.id}:{self.gold.id}:{price}"

    @property
    def page(self):
        return f"auto_renew:{self.account.id}"

    @property
    def off(self):
        return f"auto_renew_off:{self.account.id}"

    @property
    def back(self):
        return f"account_detail:{self.account.id}"

    # -- tests
    def test_the_service_page_shows_the_state(self):
        def label(account=None):
            account = account or self.account
            self.press(f"account_detail:{account.id}")
            return self.buttons().get(f"auto_renew:{account.id}")

        self.assertEqual(label(), "🔁 تمدید خودکار: خاموش")
        self.on(self.account)
        self.assertEqual(label(), "🔁 تمدید خودکار: روشن")

        set_setting(self.db, auto_renew.SETTING, 0)
        self.assertIsNone(label())
        set_setting(self.db, auto_renew.SETTING, 1)

        test = self.make_account(config.TEST_ACCOUNT_EMAIL_PREFIX + "x")
        self.make_package_order(self.gold, account=test)
        self.assertIsNone(label(test))

    def test_the_page_shows_package_price_and_when_before_yes(self):
        self.press(self.page)
        for part in ("Gold", "400", "به پایان برسد"):
            self.assertIn(part, self.text())
        self.assertEqual(list(self.buttons()), [self.yes(), self.back])
        self.assertEqual(self.stored(), (None, None))

    def test_names_are_escaped(self):
        self.gold.name = "<Gold>"
        self.account.service_title = "<home>"
        self.db.commit()
        self.press(self.page)
        self.assertIn("&lt;Gold&gt;", self.text())
        self.assertIn("&lt;home&gt;", self.text())

    def test_yes_saves_and_an_old_price_asks_again(self):
        self.press(self.yes())
        self.assertEqual(self.stored(), (self.gold.id, 400))
        self.assertIn("تمدید خودکار روشن است", self.text())
        self.assertIn("1,000", self.text())  # the balance
        self.assertEqual(list(self.buttons()), [self.off, self.back])

        self.press(self.off)
        self.gold.price = 600
        self.db.commit()
        self.press(self.yes())
        self.assertEqual(self.stored(), (None, None))
        self.assertIn("500", self.text())
        self.assertIn(self.yes(500), self.buttons())

    def test_off_works_also_after_the_service_ended(self):
        self.on(self.account)
        self.account.enable = False
        self.db.commit()
        self.press(self.page)
        self.assertEqual(self.text(), messages.AUTO_RENEW_UNAVAILABLE)
        self.assertEqual(list(self.buttons()), [self.off, self.back])
        self.press(self.off)
        self.assertEqual(self.stored(), (None, None))
        self.assertEqual(self.text(), messages.AUTO_RENEW_OFF)
        self.assertEqual(list(self.buttons()), [self.back])

    def test_an_ended_service_that_is_off_only_says_unavailable(self):
        self.account.enable = False
        self.db.commit()
        self.press(self.page)
        self.assertEqual(self.alert(), messages.AUTO_RENEW_UNAVAILABLE)
        self.bot.edit_message_text.assert_not_called()

    def test_when_it_is_on_every_page_can_turn_it_off(self):
        self.on(self.account)
        self.gold.price = 700
        self.db.commit()
        self.press(self.page)
        self.assertIn("600", self.text())
        self.assertEqual(list(self.buttons()), [self.yes(600), self.off, self.back])

        self.gold.enable = False
        self.db.commit()
        self.press(self.page)
        self.assertEqual(self.text(), messages.AUTO_RENEW_WILL_NOT.format(plan="Gold"))
        self.assertEqual(list(self.buttons()), [self.off, self.back])

        # the reason stays when a reserve waits, where check() says nothing
        reserve = self.make_package_order(self.gold, status=OrderStatus.paid)
        self.press(self.page)
        self.assertEqual(self.text(), messages.AUTO_RENEW_WILL_NOT.format(plan="Gold"))
        self.assertEqual(list(self.buttons()), [self.off, self.back])
        self.db.delete(reserve)

        self.gold.enable = True
        self.db.commit()
        self.make_package_order(self.silver, status=OrderStatus.paid).created_at = (
            self.account.created_at
        )
        self.db.commit()
        self.press(self.page)
        self.assertIn("Silver", self.text())
        ok = f"auto_renew_ok:{self.account.id}:{self.silver.id}:300"
        self.assertEqual(list(self.buttons()), [ok, self.off, self.back])

    def test_after_a_canceled_reserve_the_page_shows_what_will_be_charged(self):
        reserve = self.make_package_order(self.silver, status=OrderStatus.paid)
        reserve.created_at = datetime.utcnow()
        reserve.delivery_started_at = None
        # one just changed counts as starting, and then nothing is canceled
        self.account.modified_at = datetime.utcnow() - timedelta(hours=1)
        self.db.commit()
        self.press(f"auto_renew_ok:{self.account.id}:{self.silver.id}:300")
        self.assertEqual(self.stored(), (self.silver.id, 300))
        with patch.object(commerce_service, "_send_notification"):
            self.press(f"cancel_reserve_ok:{self.account.id}:{reserve.id}")
        self.db.refresh(reserve)
        self.assertEqual(reserve.status, OrderStatus.canceled)

        for gold_on_sale in (True, False):
            with self.subTest(gold_on_sale=gold_on_sale):
                self.gold.enable = gold_on_sale
                self.db.commit()
                self.press(self.page)
                self.assertIn("تمدید خودکار روشن است", self.text())
                self.assertIn("Silver", self.text())
                self.assertIn("300", self.text())
                self.assertNotIn("Gold", self.text())
                self.assertEqual(list(self.buttons()), [self.off, self.back])

    def test_the_handlers_are_for_subscribers_and_take_only_their_button(self):
        datas = (self.page, self.yes(), self.off)
        names = ("auto_renew_page", "auto_renew_yes", "auto_renew_no")
        for name, own in zip(names, datas):
            with self.subTest(name=name):
                self.assertIs(self.filters[name]["is_subscribed_user"], True)
                taken = [d for d in datas if self.filters[name]["func"](self.call(d))]
                self.assertEqual(taken, [own])

    def test_the_choice_is_really_saved(self):
        self.press(self.yes())
        self.assertEqual(self.stored(), (self.gold.id, 400))
        self.press(self.off)
        self.assertEqual(self.stored(), (None, None))

    def test_another_customers_or_forged_buttons_change_nothing(self):
        stranger = self.other.telegram_chat_id
        for data in (self.page, self.yes(), self.off):
            for on in (False, True):
                with self.subTest(data=data, on=on):
                    self.account.auto_renew_service_id = self.gold.id if on else None
                    self.account.auto_renew_price = 400 if on else None
                    self.db.commit()
                    before = self.stored()
                    self.press(data, chat=stranger)
                    self.assertEqual(self.stored(), before)
                    self.bot.edit_message_text.assert_not_called()

        self.on(self.account)
        for data in (
            "auto_renew_ok:x:y:z",
            "auto_renew_ok:1",
            f"{self.yes()}:1",
            f"auto_renew_ok:{self.account.id}:{self.gold.id}:{10**19}",
            "auto_renew_off:-1",
            "auto_renew_off:",
            f"{self.off}:1",
            f"{self.page}:1",
            "auto_renew:²",
        ):
            with self.subTest(data=data), patch.object(utils, "GetDB") as database:
                self.press(data)
                database.assert_not_called()
                self.bot.edit_message_text.assert_not_called()
        self.assertEqual(self.stored(), (self.gold.id, 400))

    def test_the_activity_entry_names_the_price(self):
        summary = describe(SimpleNamespace(data="auto_renew_ok:1:2:400"), set())[1]
        self.assertEqual(
            summary, "Button auto_renew_ok, account 1, service 2, price 400"
        )

    def test_every_button_fits_64_bytes(self):
        big = 2**31 - 1
        for data in (
            f"auto_renew:{big}",
            f"auto_renew_ok:{big}:{big}:{big}",
            f"auto_renew_off:{big}",
        ):
            self.assertLessEqual(len(data.encode()), 64, data)
            self.assertIsNotNone(self.pages._numbers(data, data.count(":")))

    def test_the_ready_message_offers_it_only_when_it_is_off(self):
        order = self.make_package_order(self.gold)

        def data():
            with patch.object(config, "SUBSCRIPTION_BASE_URL", "https://s.test"):
                _, keyboard = commerce_service._completion_notice(
                    self.db, order, self.user, "title"
                )
            return [row[0]["callback_data"] for row in keyboard]

        self.assertEqual(data()[3:], [self.page])
        self.on(self.account)
        self.assertEqual(len(data()), 3)
        self.account.auto_renew_service_id = None
        set_setting(self.db, auto_renew.SETTING, 0)
        self.assertEqual(len(data()), 3)

    def test_canceling_a_reserve_says_it_stays_on(self):
        self.make_package_order(self.gold, status=OrderStatus.paid)
        ask = f"cancel_reserve:{self.account.id}"
        self.press(ask)
        self.assertNotIn(messages.AUTO_RENEW_STAYS_ON, self.text())
        self.on(self.account)
        self.press(ask)
        self.assertIn(messages.AUTO_RENEW_STAYS_ON, self.text())

    def test_the_keyboard_without_the_choice_has_no_such_button(self):
        markup = BotUserKeyboard.my_account(self.account)
        data = [b.callback_data for row in markup.keyboard for b in row]
        self.assertNotIn(self.page, data)


if __name__ == "__main__":
    unittest.main()
