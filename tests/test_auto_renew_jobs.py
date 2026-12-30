"""Automatic renewal: the review job buys the package when the service ends."""

import html
import unittest
from datetime import datetime, timedelta
from unittest.mock import patch

from sqlalchemy.orm import sessionmaker

from src.activity.models import ActivityLog
from src.commerce import auto_renew
from src.commerce.exc import NoEnoughBalanceError
from src.commerce.models import Order
from src.commerce.schemas import OrderStatus
from src.commerce.service import create_order, get_reserved_order, order_price
from src.config_setting.service import set_setting
from src.database import SESSION_OPTIONS
from src.hosts.models import HostZone
from src.jobs import account_jobs, order_jobs
from src.messages import USER_NOTIFICATION_ACCOUNT_EXPIRED_RESERVE
from src.notification.models import Notification
from src.notification.schemas import NotificationType
from src.telegram.user import captions, messages
from src.users.models import User
from tests.test_auto_renew import AutoRenewCase
from tests.test_phase1_jobs_capacity import _Db

BOUGHT = "به‌طور خودکار"
RENEWED, FAILED = "account.auto_renewed", "account.auto_renew_failed"


class ReviewTest(AutoRenewCase):
    def setUp(self):
        super().setUp()
        self.gold.name = "<Gold>"
        self.ready(self.account)
        # a session like the job's: it keeps the rows it has loaded
        self.job = sessionmaker(bind=self.engine, **SESSION_OPTIONS)()
        for module in (account_jobs, order_jobs):
            patcher = patch.object(module, "GetDB", _Db(self.job))
            patcher.start()
            self.addCleanup(patcher.stop)

    def tearDown(self):
        self.job.close()
        super().tearDown()

    def ready(self, account):
        account.service_title = "<My service>"
        account.data_limit = 0
        self.on(account)
        return account

    def end(self, account):
        # the job compares it with a UTC clock: one hour could be too little
        account.expired_at = datetime.utcnow() - timedelta(days=2)
        self.db.commit()

    def review(self):
        self.db.commit()
        account_jobs.review_accounts()
        self.db.rollback()  # read everything again

    def balance(self):
        return self.db.query(User.balance).filter(User.id == self.user.id).scalar()

    def set_balance(self, balance):
        self.user.balance = balance
        self.db.commit()

    def paid_orders(self):
        return self.db.query(Order).filter(Order.status == OrderStatus.paid).count()

    def notices(self):
        rows = self.db.query(Notification).order_by(Notification.id)
        return rows.filter(Notification.type == NotificationType.account).all()

    def last_text(self):
        return self.notices()[-1].message

    def last_button(self):
        ((button,),) = self.notices()[-1].keyboard
        return button["callback_data"]

    def actions(self):
        """Without the switch, which setUp turns on."""
        rows = self.db.query(ActivityLog.action)
        return [a for (a,) in rows if a != "settings.edited"]

    def reasons(self):
        rows = self.db.query(ActivityLog).filter(ActivityLog.action == FAILED)
        return [row.details for row in rows.order_by(ActivityLog.id)]

    def todays_text(self, account, template=messages.USER_NOTIFICATION_ACCOUNT_EXPIRED):
        return template.format(
            service_title=html.escape(account.service_title),
            id=account.email,
            due=captions.EXPIRE_TIME,
        )

    def assert_not_charged(self, balance=1000):
        self.assertEqual((self.paid_orders(), self.balance()), (0, balance))
        self.assertNotIn(RENEWED, self.actions())

    # ---- it renews -------------------------------------------------------

    def test_time_and_data_both_renew(self):
        for n, (due, fields) in enumerate(
            (
                (
                    captions.EXPIRE_TIME,
                    {"expired_at": datetime.utcnow() - timedelta(days=2)},
                ),
                (
                    captions.EXCEEDED_DATA_LIMIT,
                    {"data_limit": 100, "used_traffic": 100},
                ),
            )
        ):
            with self.subTest(due):
                account = self.ready(self.make_account(f"ends{n}"))
                for name, value in fields.items():
                    setattr(account, name, value)
                self.set_balance(1000)
                self.review()
                order = get_reserved_order(self.db, account.id)
                self.assertEqual(
                    (order.service_id, order_price(order)), (self.gold.id, 400)
                )
                self.assertEqual(self.balance(), 600)
                self.assertFalse(account.enable)  # the order job starts it
                for part in (BOUGHT, due, "&lt;Gold&gt;", "&lt;My service&gt;"):
                    self.assertIn(part, self.last_text())
                self.assertIsNone(self.notices()[-1].keyboard)
                self.assertEqual(self.actions().count(RENEWED), n + 1)
                self.assertEqual(self.reasons(), [])

    def test_a_lower_price_is_charged_as_it_is(self):
        self.gold.discount = 200
        self.end(self.account)
        self.review()
        self.assertEqual((self.paid_orders(), self.balance()), (1, 700))

    def test_a_topup_during_the_run_counts(self):
        self.set_balance(0)
        loaded = self.job.get(User, self.user.id)
        self.assertEqual(loaded.balance, 0)
        self.set_balance(1000)
        self.assertEqual(loaded.balance, 0)
        self.end(self.account)
        self.review()
        self.assertEqual((self.paid_orders(), self.balance()), (1, 600))

    def test_a_stop_after_buying_charges_once(self):
        self.gold.data_limit = 0
        self.gold.host_zones = [self.db.get(HostZone, 1)]
        self.db.get(HostZone, 1).max_account = 5
        self.end(self.account)
        with patch.object(
            account_jobs, "update_account_status", side_effect=RuntimeError
        ):
            self.review()
        self.assertEqual((self.paid_orders(), self.account.enable), (1, True))
        self.review()
        self.assertEqual(
            (self.paid_orders(), self.balance(), self.account.enable), (1, 600, False)
        )
        order_jobs.process_paid_orders()
        self.review()
        self.assertEqual(
            (self.paid_orders(), self.balance(), self.account.enable), (0, 600, True)
        )
        self.assertEqual(self.account.auto_renew_service_id, self.gold.id)

    # ---- it asks ---------------------------------------------------------

    def test_low_balance_asks_and_stays_on(self):
        self.set_balance(150)
        self.end(self.account)
        self.review()
        self.assert_not_charged(balance=150)
        self.assertFalse(self.account.enable)
        self.assertIn("<b>250 تومان</b>", self.last_text())
        self.assertIn("&lt;Gold&gt;", self.last_text())
        self.assertEqual(
            self.last_button(), f"tu:start:{self.gold.id}:{self.account.id}"
        )
        self.assertEqual(self.account.auto_renew_service_id, self.gold.id)
        self.assertEqual(self.reasons(), [{"reason": "low"}])

    def test_a_higher_price_or_a_package_not_sold_asks_and_turns_it_off(self):
        for n, (fields, reason, prices, button) in enumerate(
            (
                (
                    {"price": 600},
                    "price_up",
                    ("400", "500"),
                    "buy_service_step_1:{service}:{account}",
                ),
                ({"enable": False}, "not_sold", (), "recharge_service_1:{account}"),
            )
        ):
            with self.subTest(reason):
                account = self.ready(self.make_account(f"asks{n}"))
                for name, value in fields.items():
                    setattr(self.gold, name, value)
                self.end(account)
                self.review()
                self.assert_not_charged()
                self.assertFalse(account.enable)
                for part in ("&lt;Gold&gt;", *prices):
                    self.assertIn(part, self.last_text())
                self.assertEqual(
                    self.last_button(),
                    button.format(service=self.gold.id, account=account.id),
                )
                self.assertEqual(
                    (account.auto_renew_service_id, account.auto_renew_price),
                    (None, None),
                )
                self.assertEqual(self.reasons()[n:], [{"reason": reason}])
                self.assertEqual(self.actions().count("account.auto_renew_off"), n + 1)

    def test_no_second_charge_within_a_day(self):
        first = self.db.query(Order).one()  # created long ago: it was a reserve
        first.delivery_started_at = datetime.utcnow() - timedelta(hours=1)
        newer = self.make_package_order(self.gold)
        newer.created_at += timedelta(days=5)
        self.end(self.account)
        self.review()
        self.assert_not_charged()
        self.assertFalse(self.account.enable)
        self.assertEqual(self.account.auto_renew_service_id, self.gold.id)
        self.assertEqual(self.reasons(), [{"reason": "too_soon"}])
        self.assertIn("کمتر از یک روز", self.last_text())
        self.assertEqual(self.last_button(), f"recharge_service_1:{self.account.id}")

    def test_a_day_later_it_renews(self):
        order = self.db.query(Order).one()
        order.delivery_started_at = datetime.utcnow() - timedelta(hours=25)
        self.end(self.account)
        self.review()
        self.assertEqual((self.paid_orders(), self.balance()), (1, 600))

    def test_two_services_and_money_for_one(self):
        other = self.ready(self.make_account("other"))
        self.set_balance(500)
        self.end(self.account)
        self.end(other)
        self.review()
        self.assertEqual((self.paid_orders(), self.balance()), (1, 100))
        self.assertFalse(self.account.enable or other.enable)
        first, second = [notice.message for notice in self.notices()]
        self.assertIn(BOUGHT, first)
        self.assertIn("<b>300 تومان</b>", second)

    # ---- it changes while the job buys -----------------------------------

    def review_with(self, meanwhile):
        """`meanwhile` happens after the check and before the purchase."""

        def buy(*args, **kwargs):
            meanwhile()
            return create_order(*args, **kwargs)

        self.end(self.account)
        with patch.object(auto_renew, "create_order", side_effect=buy):
            self.review()

    def test_money_spent_at_the_same_moment_asks(self):
        self.review_with(lambda: self.set_balance(100))
        self.assert_not_charged(balance=100)
        self.assertEqual(self.reasons(), [{"reason": "low"}])
        self.assertIn("<b>300 تومان</b>", self.last_text())
        self.assertFalse(self.account.enable)

    def test_a_reserve_bought_at_the_same_moment_is_used(self):
        self.review_with(
            lambda: self.make_package_order(self.silver, status=OrderStatus.paid)
        )
        self.assertEqual((self.paid_orders(), self.balance()), (1, 1000))
        self.assertEqual(self.reasons(), [])
        self.assertEqual(
            self.last_text(),
            self.todays_text(self.account, USER_NOTIFICATION_ACCOUNT_EXPIRED_RESERVE),
        )

    def review_after(self, **changed):
        """Another session changes the account after the job has loaded it."""
        charge = auto_renew.charge

        def changed_first(db, account):
            for name, value in changed.items():
                self.assertNotEqual(getattr(account, name), value)
                setattr(self.account, name, value)
            self.db.commit()
            return charge(db, account)

        with patch.object(auto_renew, "charge", side_effect=changed_first):
            self.review()
        self.assert_not_charged()
        self.assertFalse(self.account.enable)

    def test_turned_off_after_the_job_loaded_it(self):
        self.end(self.account)
        self.review_after(enable=False)
        self.assertEqual(self.reasons(), [])
        self.assertEqual(self.last_text(), self.todays_text(self.account))

    def test_renewal_turned_off_after_the_job_loaded_it(self):
        self.end(self.account)
        self.review_after(auto_renew_service_id=None, auto_renew_price=None)
        self.assertEqual(self.reasons(), [])
        self.assertEqual(self.last_text(), self.todays_text(self.account))

    def test_a_lower_price_accepted_after_the_job_loaded_it(self):
        self.end(self.account)
        self.review_after(auto_renew_price=300)
        self.assertEqual(self.reasons(), [{"reason": "price_up"}])
        self.assertIn("300", self.last_text())

    def test_extended_after_the_job_loaded_it(self):
        self.end(self.account)
        self.review_after(expired_at=datetime.utcnow() + timedelta(days=5))
        self.assertEqual(self.reasons(), [])

    def test_data_reset_after_the_job_loaded_it(self):
        self.account.data_limit = self.account.used_traffic = 100
        self.review_after(used_traffic=0)
        self.assertEqual(self.reasons(), [])

    # ---- it has no part in it --------------------------------------------

    def test_a_reserve_is_used_first(self):
        self.make_package_order(self.gold, status=OrderStatus.paid)
        self.end(self.account)
        self.review()
        self.assertEqual((self.paid_orders(), self.balance()), (1, 1000))
        self.assertEqual(
            self.last_text(),
            self.todays_text(self.account, USER_NOTIFICATION_ACCOUNT_EXPIRED_RESERVE),
        )
        self.assertIsNone(self.notices()[-1].keyboard)

    def test_a_banned_customer_is_never_charged(self):
        loaded = self.job.get(User, self.user.id)
        self.assertFalse(loaded.banned)
        self.user.banned = True
        self.end(self.account)
        for run in ("the job has the customer from before the ban", "it knows"):
            with self.subTest(run):
                self.review()
                self.assert_not_charged()
                self.assertFalse(self.account.enable)
                self.account.enable = True
                self.db.commit()

    def test_off_by_an_operator_is_never_charged(self):
        self.account.enable = False
        self.account.data_limit = self.account.used_traffic = 100
        self.end(self.account)
        self.review()
        self.assert_not_charged()
        self.assertEqual((self.notices(), self.actions()), ([], []))

    def test_switch_off_gives_exactly_todays_message(self):
        set_setting(self.db, auto_renew.SETTING, 0)
        without = self.ready(self.make_account("without"))
        without.auto_renew_service_id = without.auto_renew_price = None
        self.end(self.account)
        self.end(without)
        self.review()
        self.assert_not_charged()
        self.assertEqual(
            sorted(
                (n.message, n.keyboard[0][0]["callback_data"]) for n in self.notices()
            ),
            sorted(
                (self.todays_text(a), f"recharge_service_1:{a.id}")
                for a in (self.account, without)
            ),
        )
        self.assertEqual(set(self.actions()), {"account.expired"})
        self.assertEqual(self.account.auto_renew_service_id, self.gold.id)

    def test_an_error_never_keeps_an_ended_service_on(self):
        for n, error in enumerate((RuntimeError("x"), NoEnoughBalanceError(400))):
            with self.subTest(error):
                account = self.ready(self.make_account(f"error{n}"))
                self.end(account)
                with patch.object(auto_renew, "create_order", side_effect=error):
                    self.review()
                self.assertFalse(account.enable)
                self.assert_not_charged()
                self.assertEqual(self.last_text(), self.todays_text(account))
                self.assertEqual(self.last_button(), f"recharge_service_1:{account.id}")
                self.assertEqual(self.reasons()[n:], [{"reason": "error"}])
                self.assertEqual(account.auto_renew_service_id, self.gold.id)


if __name__ == "__main__":
    unittest.main()
