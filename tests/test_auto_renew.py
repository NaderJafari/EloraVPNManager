"""Automatic renewal: the rules of src.commerce.auto_renew."""

import unittest
import uuid
from datetime import datetime, timedelta
from unittest.mock import patch

from sqlalchemy import update

from src import config
from src.accounts.models import Account
from src.activity.models import ActivityLog
from src.commerce import auto_renew
from src.commerce import service as commerce_service
from src.commerce.auto_renew import State
from src.commerce.models import Service
from src.commerce.schemas import OrderStatus
from src.config_setting.service import set_setting
from src.users.models import User
from tests.discount_db import DiscountTestCase


class AutoRenewCase(DiscountTestCase):
    """A customer with a paid service on sale; later tasks build on this."""

    def setUp(self):
        super().setUp()
        self.user = self.make_user(balance=1000)
        self.gold = self.make_plan("Gold", price=500, discount=100)
        self.silver = self.make_plan("Silver", price=300)
        self.account = self.make_account()
        self.make_package_order(self.gold)
        set_setting(self.db, auto_renew.SETTING, 1)

    def make_plan(self, name, price, discount=0):
        service = Service(name=name, price=price, discount=discount, duration=30)
        self.db.add(service)
        self.db.commit()
        return service

    def make_account(self, email="customer"):
        account = Account(
            user_id=self.user.id,
            host_zone_id=1,
            uuid=str(uuid.uuid4()),
            email=email,
            enable=True,
        )
        self.db.add(account)
        self.db.commit()
        return account

    def make_package_order(self, service, status=OrderStatus.completed, account=None):
        order = self.make_order(self.user, status=status)
        order.account_id = (account or self.account).id
        order.service_id = None if service is None else service.id
        order.created_at = datetime.utcnow() - timedelta(days=30)
        order.delivery_started_at = order.created_at
        self.db.commit()
        return order

    def on(self, account, price=400):
        account.auto_renew_service_id = self.gold.id
        account.auto_renew_price = price
        self.db.commit()


class AutoRenewTest(AutoRenewCase):
    def setting(self):
        return (self.account.auto_renew_service_id, self.account.auto_renew_price)

    def records(self, action):
        return self.db.query(ActivityLog).filter(ActivityLog.action == action).all()

    def test_the_switch_is_off_unless_it_is_one(self):
        for value, expected in (
            (None, False),
            (0, False),
            ("0", False),
            ("False", False),
            (1, True),
            ("1", True),
        ):
            set_setting(self.db, auto_renew.SETTING, value)
            self.assertEqual(auto_renew.enabled(self.db), expected, value)

    def test_price_is_never_below_zero(self):
        self.assertEqual(auto_renew.price_of(Service(price=500, discount=100)), 400)
        self.assertEqual(auto_renew.price_of(Service(price=100, discount=500)), 0)
        self.assertEqual(auto_renew.price_of(Service(price=None, discount=None)), 0)

    def test_the_last_package_is_from_the_newest_paid_or_completed_order(self):
        newest = self.make_package_order(self.silver, status=OrderStatus.paid)
        newest.created_at = datetime.utcnow()
        custom = self.make_package_order(None)
        custom.created_at = datetime.utcnow()
        canceled = self.make_package_order(self.gold, status=OrderStatus.canceled)
        canceled.created_at = datetime.utcnow()
        self.db.commit()
        found = auto_renew.last_package(self.db, self.account.id)
        self.assertEqual(found.id, self.silver.id)

    def test_the_offer_needs_a_live_paid_service_on_sale(self):
        def offered(account=None):
            return auto_renew.can_offer(self.db, account or self.account)

        self.assertTrue(offered())

        set_setting(self.db, auto_renew.SETTING, 0)
        self.assertFalse(offered())
        set_setting(self.db, auto_renew.SETTING, 1)

        self.account.enable = False
        self.assertFalse(offered())
        self.account.enable = True

        test = self.make_account(config.TEST_ACCOUNT_EMAIL_PREFIX + "x")
        self.make_package_order(self.gold, account=test)
        self.assertFalse(offered(test))

        self.gold.enable = False
        self.assertFalse(offered())
        self.gold.enable = True

        with patch.object(config, "TEST_SERVICE_ID", self.gold.id):
            self.assertFalse(offered())

        self.assertFalse(offered(self.make_account("no_order")))
        self.assertTrue(offered())

    def test_turning_on_stores_the_package_and_the_price_shown(self):
        self.assertTrue(
            auto_renew.turn_on(self.db, self.account, self.gold.id, price=400)
        )
        self.db.rollback()  # only what was committed stays
        self.assertEqual(self.setting(), (self.gold.id, 400))
        self.assertEqual(len(self.records("account.auto_renew_on")), 1)

    def test_turning_on_is_refused_when_the_page_is_old(self):
        self.assertFalse(auto_renew.turn_on(self.db, self.account, self.gold.id, 399))
        self.assertFalse(auto_renew.turn_on(self.db, self.account, self.silver.id, 400))
        self.assertIsNone(self.account.auto_renew_service_id)
        self.assertEqual(self.records("account.auto_renew_on"), [])

    def test_turning_off_records_the_reason_once(self):
        self.on(self.account)
        self.assertTrue(auto_renew.turn_off(self.db, self.account, "customer"))
        self.db.rollback()
        self.assertEqual(self.setting(), (None, None))
        self.assertFalse(auto_renew.turn_off(self.db, self.account, "customer"))
        entries = self.records("account.auto_renew_off")
        self.assertEqual([e.details for e in entries], [{"reason": "customer"}])

    def test_turning_on_or_off_leaves_modified_at(self):
        before = self.account.modified_at
        auto_renew.turn_on(self.db, self.account, self.gold.id, 400)
        self.assertEqual(self.account.modified_at, before)
        auto_renew.turn_off(self.db, self.account, "customer")
        self.assertEqual(self.account.modified_at, before)

    def check_after(self, model, row_id, **values):
        """check() when another session changed a row this one already loaded."""
        # as the review job's session: nothing expires by itself
        self.db.expire_on_commit = False
        self.account.user.balance, self.gold.price, self.gold.enable
        self.db.execute(
            update(model)
            .where(model.id == row_id)
            .values(**values)
            .execution_options(synchronize_session=False)
        )
        found = auto_renew.check(self.db, self.account)
        self.db.rollback()
        return found

    def test_check_names_the_state(self):
        self.on(self.account)
        found = auto_renew.check(self.db, self.account)
        self.assertEqual(found[0], State.ready)
        self.assertEqual(found.service.id, self.gold.id)
        self.assertEqual((found.price, found.accepted, found.missing), (400, 400, 0))

        found = self.check_after(User, self.user.id, balance=150)
        self.assertEqual((found.state, found.missing), (State.low, 250))

        found = self.check_after(User, self.user.id, balance=-150)
        self.assertEqual((found.state, found.missing), (State.low, 550))

        found = self.check_after(Service, self.gold.id, price=600)
        self.assertEqual(
            (found.state, found.price, found.accepted), (State.price_up, 500, 400)
        )

        found = self.check_after(Service, self.gold.id, enable=False)
        self.assertEqual(found.state, State.not_sold)

        found = self.check_after(Service, self.gold.id, discount=200)
        self.assertEqual((found.state, found.price), (State.ready, 300))

    def test_check_still_applies_to_a_service_that_is_off(self):
        self.on(self.account)
        self.account.enable = False
        self.db.commit()
        self.assertEqual(auto_renew.check(self.db, self.account).state, State.ready)

    def test_check_is_none_when_it_does_not_apply(self):
        def check(account=None):
            return auto_renew.check(self.db, account or self.account)

        self.assertIsNone(check())  # not turned on
        self.on(self.account)

        set_setting(self.db, auto_renew.SETTING, 0)
        self.assertIsNone(check())
        set_setting(self.db, auto_renew.SETTING, 1)

        reserve = self.make_package_order(self.gold, status=OrderStatus.paid)
        self.assertIsNone(check())
        reserve.status = OrderStatus.canceled
        self.db.commit()

        self.user.banned = True
        self.db.commit()
        self.assertIsNone(check())
        self.user.banned = False

        test = self.make_account(config.TEST_ACCOUNT_EMAIL_PREFIX + "x")
        self.on(test)
        self.assertIsNone(check(test))
        self.assertIsNotNone(check())

    def complete(self, service):
        order = self.make_package_order(service, status=OrderStatus.paid)
        with patch.object(commerce_service, "_send_notification"):
            commerce_service.complete_order(self.db, order)

    def test_another_package_turns_it_off_and_the_same_or_none_does_not(self):
        self.on(self.account)
        self.complete(self.gold)
        self.complete(None)
        self.assertEqual(self.setting(), (self.gold.id, 400))
        self.assertEqual(self.records("account.auto_renew_off"), [])

        self.complete(self.silver)
        self.db.rollback()
        self.assertEqual(self.setting(), (None, None))
        entries = self.records("account.auto_renew_off")
        self.assertEqual([e.details for e in entries], [{"reason": "package changed"}])


if __name__ == "__main__":
    unittest.main()
