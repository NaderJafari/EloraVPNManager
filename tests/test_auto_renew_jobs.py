"""Automatic renewal: the review job buys the package when the service ends."""

import html
import unittest
from datetime import datetime, timedelta
from unittest.mock import patch

from sqlalchemy.orm import sessionmaker

from src import config
from src.accounts import router
from src.accounts.schemas import AccountModify
from src.activity.models import ActivityLog
from src.commerce import auto_renew
from src.commerce.exc import NoEnoughBalanceError
from src.commerce.models import Order
from src.commerce.schemas import OrderStatus
from src.commerce.service import create_order, get_reserved_order, order_price
from src.config_setting.service import set_setting
from src.database import SESSION_OPTIONS
from src.hosts.models import HostZone
from src.jobs import account_jobs, notification_jobs, order_jobs
from src.messages import (
    AUTO_RENEW_OFF_BY_OPERATOR,
    EXPIRE_TIME_LAST_DAY_NOTIFICATION,
    USER_NOTIFICATION_ACCOUNT_EXPIRED_RESERVE,
)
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

    def test_a_free_package_renews_with_a_balance_below_zero(self):
        self.gold.discount = self.gold.price
        self.on(self.account, price=0)
        self.set_balance(-150)
        self.end(self.account)
        self.review()
        order = get_reserved_order(self.db, self.account.id)
        self.assertEqual((order.service_id, order_price(order)), (self.gold.id, 0))
        self.assertEqual((self.paid_orders(), self.balance()), (1, -150))
        self.assertEqual(self.reasons(), [])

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

    def test_the_service_that_ended_first_gets_the_money(self):
        # the opposite order of the ids; self.account has no end date and is last
        later = self.ready(self.make_account("later"))
        first = self.ready(self.make_account("first"))
        self.account.data_limit = self.account.used_traffic = 100
        self.end(later)
        first.expired_at = later.expired_at - timedelta(minutes=4)
        self.set_balance(400)
        self.review()
        self.assertEqual((self.paid_orders(), self.balance()), (1, 0))
        self.assertIsNotNone(get_reserved_order(self.db, first.id))
        for notice, account in zip(self.notices(), (first, later, self.account)):
            self.assertIn(account.email, notice.message)

    # ---- after a ban -----------------------------------------------------

    def review_banned(self, banned):
        self.user.banned = banned
        self.db.commit()
        self.job.expire_all()  # each run of the job has a new session
        self.review()

    def test_a_service_that_ended_during_a_ban_asks(self):
        for n, fields in enumerate(
            (
                {"expired_at": datetime.utcnow() - timedelta(days=2)},
                {"data_limit": 100, "used_traffic": 100},
            )
        ):
            with self.subTest(fields):
                account = self.ready(self.make_account(f"banned{n}"))
                self.review_banned(True)
                self.assertTrue(account.disabled_by_ban)
                for name, value in fields.items():
                    setattr(account, name, value)
                self.review_banned(False)
                self.review()  # and not one run later
                self.assert_not_charged()
                self.assertEqual(
                    (account.enable, account.disabled_by_ban), (False,) * 2
                )
                self.assertEqual(self.actions().count("account.expired"), n + 1)
                self.assertIn(account.email, self.last_text())
                self.assertEqual(self.last_button(), f"recharge_service_1:{account.id}")
                self.assertEqual(account.auto_renew_service_id, self.gold.id)
                self.assertEqual(self.reasons(), [])

    def test_a_stop_while_a_ban_is_lifted_charges_nothing_later(self):
        self.review_banned(True)
        self.end(self.account)
        record = account_jobs.record

        def stop(db, action, **fields):
            if action == "account.expired":
                raise RuntimeError
            record(db, action, **fields)

        with patch.object(account_jobs, "record", side_effect=stop):
            self.review_banned(False)
        self.review()
        self.assert_not_charged()
        self.assertFalse(self.account.enable)
        self.assertEqual(self.last_text(), self.todays_text(self.account))

    def test_a_service_that_ends_after_the_ban_renews(self):
        self.review_banned(True)
        self.assertFalse(self.account.enable)
        self.review_banned(False)
        self.assertTrue(self.account.enable)
        self.assert_not_charged()
        self.end(self.account)
        self.review()
        self.assertEqual((self.paid_orders(), self.balance()), (1, 600))

    # ---- an operator edits the account -----------------------------------

    def save(self, **fields):
        """The edit form of the panel, which sends the whole account."""
        account = self.account
        body = AccountModify(
            id=account.id,
            user_id=account.user_id,
            host_zone_id=account.host_zone_id,
            uuid=account.uuid,
            email=account.email,
            **{
                "enable": account.enable,
                "expired_at": account.expired_at,
                "data_limit": account.data_limit,
                **fields,
            },
        )
        router.modify_account(account.id, body, db=self.db, admin=None)
        self.db.rollback()

    def test_an_ended_service_switched_on_by_an_operator_asks(self):
        for n, fields in enumerate(
            (
                {},
                {
                    "expired_at": datetime.utcnow() + timedelta(days=5),
                    "data_limit": 100,
                },
            )
        ):
            with self.subTest(fields):
                self.on(self.account)
                self.account.enable, self.account.used_traffic = False, 100
                self.end(self.account)
                self.save(enable=True, **fields)
                self.assertTrue(self.account.enable)
                self.assertIsNone(self.account.auto_renew_service_id)
                row = (
                    self.db.query(ActivityLog)
                    .filter(ActivityLog.action == "account.auto_renew_off")
                    .order_by(ActivityLog.id.desc())
                    .first()
                )
                self.assertEqual(row.details, {"reason": "operator"})
                self.assertEqual(
                    self.last_text(),
                    AUTO_RENEW_OFF_BY_OPERATOR.format(
                        service_title="&lt;My service&gt;"
                    ),
                )
                self.review()
                self.assert_not_charged()
                self.assertFalse(self.account.enable)
                self.assertEqual(self.reasons(), [])
                self.assertEqual(len(self.notices()), 2 * (n + 1))
                self.assertEqual(
                    self.last_button(), f"recharge_service_1:{self.account.id}"
                )

    def test_a_message_that_fails_keeps_the_edit(self):
        self.account.enable = False
        self.end(self.account)
        with patch.object(
            router, "create_notification", side_effect=RuntimeError
        ) as told:
            self.save(enable=True)
        told.assert_called_once()
        self.assertTrue(self.account.enable)
        self.assertIsNone(self.account.auto_renew_service_id)

    def test_the_edit_and_the_turn_off_are_saved_together(self):
        self.account.enable = False
        self.end(self.account)
        with patch.object(router.service, "update_account", side_effect=RuntimeError):
            with self.assertRaises(RuntimeError):
                self.save(enable=True)
        self.db.rollback()
        self.assertEqual(self.account.auto_renew_service_id, self.gold.id)
        self.assertEqual(self.actions(), [])

    def test_other_edits_keep_it_on(self):
        future = datetime.utcnow() + timedelta(days=5)
        for enable, fields in (
            (False, {"enable": True, "expired_at": future}),
            (True, {"user_title": "x"}),
            (False, {"user_title": "y"}),
        ):
            with self.subTest(fields):
                self.account.enable = enable
                self.end(self.account)
                self.save(**fields)
                self.assertEqual(self.account.auto_renew_service_id, self.gold.id)
        self.assertEqual(self.notices(), [])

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

    def test_turned_off_after_the_job_loaded_it(self):
        self.end(self.account)
        self.review_after(enable=False)
        self.assertFalse(self.account.enable)
        self.assertEqual((self.notices(), self.actions()), ([], []))

    def test_renewal_turned_off_after_the_job_loaded_it(self):
        self.end(self.account)
        self.review_after(auto_renew_service_id=None, auto_renew_price=None)
        self.assertFalse(self.account.enable)
        self.assertEqual(self.reasons(), [])
        self.assertEqual(self.last_text(), self.todays_text(self.account))

    def test_a_lower_price_accepted_after_the_job_loaded_it(self):
        self.end(self.account)
        self.review_after(auto_renew_price=300)
        self.assertFalse(self.account.enable)
        self.assertEqual(self.reasons(), [{"reason": "price_up"}])
        self.assertIn("300", self.last_text())

    def test_extended_after_the_job_loaded_it(self):
        self.end(self.account)
        self.review_after(expired_at=datetime.utcnow() + timedelta(days=5))
        self.assertTrue(self.account.enable)
        self.assertEqual((self.notices(), self.actions()), ([], []))

    def test_data_reset_after_the_job_loaded_it(self):
        self.account.data_limit = self.account.used_traffic = 100
        self.review_after(used_traffic=0)
        self.assertTrue(self.account.enable)
        self.assertEqual((self.notices(), self.actions()), ([], []))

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

    def test_an_error_after_the_purchase_is_saved_is_no_failure(self):
        def buy(*args, **kwargs):
            create_order(*args, **kwargs)
            raise RuntimeError

        self.end(self.account)
        with patch.object(auto_renew, "create_order", side_effect=buy):
            self.review()
        self.assertEqual((self.paid_orders(), self.balance()), (1, 600))
        self.assertFalse(self.account.enable)
        self.assertEqual((self.actions().count(RENEWED), self.reasons()), (1, []))
        self.assertEqual(
            self.last_text(),
            self.todays_text(self.account, USER_NOTIFICATION_ACCOUNT_EXPIRED_RESERVE),
        )

    def test_an_error_that_cannot_be_looked_into_is_a_failure(self):
        self.end(self.account)
        with patch.object(auto_renew, "create_order", side_effect=RuntimeError):
            with patch.object(
                auto_renew, "get_reserved_order", side_effect=(None, RuntimeError)
            ) as looked:
                self.review()
        self.assertEqual(looked.call_count, 2)
        self.assert_not_charged()
        self.assertFalse(self.account.enable)
        self.assertEqual(self.reasons(), [{"reason": "error"}])

    def test_the_turn_off_and_its_reason_are_saved_together(self):
        record = auto_renew.record

        def fail(db, action, **fields):
            if action == FAILED:
                raise RuntimeError
            record(db, action, **fields)

        self.gold.price = 600
        self.end(self.account)
        with patch.object(auto_renew, "record", side_effect=fail):
            self.review()
        self.assertEqual(self.account.auto_renew_service_id, self.gold.id)
        self.assertNotIn("account.auto_renew_off", self.actions())
        self.assertEqual(self.reasons(), [{"reason": "error"}])


class ReminderTest(AutoRenewCase):
    """The four reminders before a service ends."""

    NOW = datetime(2030, 1, 10, 12, 0)
    DAYS = ((2, 3), (0, 1))  # the windows the scheduler runs
    PERCENTS = ((80, 95), (95, 100))

    def setUp(self):
        super().setUp()
        self.job = sessionmaker(bind=self.engine, **SESSION_OPTIONS)()
        patcher = patch.object(notification_jobs, "GetDB", _Db(self.job))
        patcher.start()
        self.addCleanup(patcher.stop)
        self.gold.name = "<Gold>"
        self.account.enable = False  # only the services made below are reminded

    def tearDown(self):
        self.job.close()
        super().tearDown()

    def four(self, renews=True):
        """One service for each reminder."""
        accounts = []
        for n, fields in enumerate(
            (
                {"expired_at": self.NOW + timedelta(days=2, hours=1)},
                {"expired_at": self.NOW + timedelta(hours=1)},
                {"data_limit": 100, "used_traffic": 85},
                {"data_limit": 100, "used_traffic": 97},
            )
        ):
            account = self.make_account(f"soon{n}{renews}")
            account.service_title = "<My {x}>"  # braces must not be formatted
            for name, value in fields.items():
                setattr(account, name, value)
            if renews:
                self.on(account)
            accounts.append(account)
        self.db.commit()
        return accounts

    def run_jobs(self):
        self.db.commit()
        for window in self.DAYS:
            notification_jobs.days_to_expire_notification_job(*window, now=self.NOW)
        for window in self.PERCENTS:
            notification_jobs.percent_used_traffic_notification_job(*window)
        self.db.rollback()

    def sent(self, accounts):
        """(text, button data) of each service, in the order of `accounts`."""
        result = []
        for account in accounts:
            notice = (
                self.db.query(Notification)
                .filter(Notification.account_id == account.id)
                .one()
            )
            ((button,),) = notice.keyboard
            result.append((notice.message, button["callback_data"]))
        return result

    def leads(self, account):
        title = html.escape(account.service_title)
        return [
            f"کمتر از {days} روز تا پایان اعتبار سرویس {title} شما با شناسه {account.email} "
            for days in (3, "یک")
        ] + [
            f"بیش از {percent} درصد از حجم سرویس {title} با شناسه {account.email} "
            for percent in (80, 95)
        ]

    def check_all(self, parts, button):
        accounts = self.four()
        self.run_jobs()
        for n, (account, (text, data)) in enumerate(zip(accounts, self.sent(accounts))):
            for part in (self.leads(account)[n], "&lt;Gold&gt;", *parts):
                self.assertIn(part, text)
            self.assertEqual(
                data, button.format(service=self.gold.id, account=account.id)
            )

    def test_each_reminder_says_it_will_renew(self):
        self.check_all(("<b>400 تومان</b>", "کافی باشد"), "auto_renew:{account}")
        self.run_jobs()
        self.assertEqual(self.db.query(Notification).count(), 4)

    def test_a_reminder_with_a_low_balance_says_how_much(self):
        self.user.balance = 150
        self.check_all(("<b>250 تومان</b>",), "tu:start:{service}:{account}")

    def test_a_reminder_with_a_new_price(self):
        self.gold.price = 600
        self.check_all(("400", "<b>500 تومان</b>"), "auto_renew:{account}")

    def test_a_reminder_with_no_package(self):
        self.gold.enable = False
        self.check_all(("دیگر فروخته نمی‌شود",), "recharge_service_1:{account}")

    def test_without_it_the_four_reminders_are_unchanged(self):
        for case, renews, switch in (("not turned on", False, 1), ("off", True, 0)):
            with self.subTest(case):
                set_setting(self.db, auto_renew.SETTING, switch)
                accounts = self.four(renews)
                self.run_jobs()
                title = html.escape("<My {x}>")
                expected = [
                    messages.EXPIRE_TIME_NOTIFICATION.format(
                        service_title=title, account_email=accounts[0].email, days=3
                    ),
                    EXPIRE_TIME_LAST_DAY_NOTIFICATION.format(
                        service_title=title, account_email=accounts[1].email
                    ),
                ] + [
                    messages.USED_TRAFFIC_NOTIFICATION.format(
                        admin_id=config.TELEGRAM_ADMIN_USER_NAME,
                        account_email=account.email,
                        service_title=title,
                        used_traffic_percent=percent,
                    )
                    for account, percent in zip(accounts[2:], (80, 95))
                ]
                self.assertEqual(
                    self.sent(accounts),
                    [
                        (text, f"recharge_service_1:{account.id}")
                        for text, account in zip(expected, accounts)
                    ],
                )
                for account in accounts:
                    account.enable = False
                self.db.commit()


if __name__ == "__main__":
    unittest.main()
