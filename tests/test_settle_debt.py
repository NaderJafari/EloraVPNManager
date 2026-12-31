"""Settle debt: one payment for each unpaid order, on the day the order was charged."""

import unittest
from datetime import datetime
from unittest.mock import patch

from fastapi import HTTPException
from pydantic import ValidationError

import src.commerce.router as commerce_router
import src.commerce.service as commerce
from src.activity.models import ActivityLog
from src.commerce.models import Order, Payment, Transaction
from src.commerce.reports import get_money_report
from src.commerce.schemas import (
    DebtSettle,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
    TransactionType,
)
from src.commerce.settlement import get_settlement
from src.users.models import User
from tests.test_ledger_corrections import BOSS, LedgerCase


def month(number):
    return datetime(2026, number, 10, 12)


class SettleCase(LedgerCase):
    def book(self, amount, when, type_=TransactionType.adjustment, **fields):
        self.db.add(
            Transaction(user_id=1, amount=amount, created_at=when, type=type_, **fields)
        )
        commerce._change_balance(self.db, 1, amount)
        self.db.commit()
        self.db.refresh(self.user)

    def sale(self, id_, price, when):
        self.db.add(
            Order(
                id=id_,
                user_id=1,
                service_id=1,
                total=price,
                status=OrderStatus.completed,
                created_at=when,
            )
        )
        self.db.flush()
        self.book(-price, when, TransactionType.order, order_id=id_)

    def top_up(self, amount, when, order_id=None):
        payment = Payment(
            user_id=1, order_id=order_id, total=amount, status=PaymentStatus.paid
        )
        self.db.add(payment)
        self.db.flush()
        self.book(amount, when, TransactionType.payment, payment_id=payment.id)
        return payment

    def preview(self):
        return get_settlement(self.db, self.user)

    def owed(self):
        """[(order, amount)] of the preview, and what belongs to no order."""
        plan = self.preview()
        rows = [(row["order_id"], row["amount"]) for row in plan["orders"]]
        self.assertEqual(
            sum(amount for _, amount in rows) + plan["without_order"], plan["debt"]
        )
        return rows, plan["without_order"]

    def settle(self, orders=None, **fields):
        if orders is None:
            orders = self.owed()[0]
        return commerce_router.settle_user_debt(
            user_id=1,
            payload=DebtSettle(
                orders=[{"order_id": id_, "amount": amount} for id_, amount in orders],
                **fields,
            ),
            db=self.db,
            admin=BOSS,
        )


class WhichOrdersTest(SettleCase):
    def test_no_debt(self):
        self.top_up(100, month(1))
        self.sale(1, 100, month(2))
        self.assertEqual(self.preview(), {"debt": 0, "without_order": 0, "orders": []})

    def test_the_debt_is_on_the_newest_orders_and_the_oldest_may_be_partial(self):
        self.top_up(150, month(1))
        for number in (1, 2, 3):
            self.sale(number, 100, month(number + 1))
        self.assertEqual(self.owed(), ([(3, 100), (2, 50)], 0))
        first = self.preview()["orders"][0]
        self.assertEqual(first["charged_at"], month(4))
        self.assertEqual((first["price"], first["service_name"]), (100, "<Gold>"))

    def test_only_what_was_not_refunded_counts(self):
        self.sale(1, 100, month(1))
        self.sale(2, 100, month(2))
        self.sale(3, 100, month(3))
        self.book(30, month(4), TransactionType.order, order_id=2)
        self.book(100, month(4), TransactionType.order, order_id=3)
        self.assertEqual(self.owed(), ([(2, 70), (1, 100)], 0))

    def test_an_order_with_its_own_payment_is_paid(self):
        self.sale(1, 100, month(1))
        self.sale(2, 100, month(2))
        self.top_up(100, month(2), order_id=2)
        self.sale(3, 100, month(3))
        self.top_up(40, month(3), order_id=3)
        self.assertEqual(self.owed(), ([(3, 60), (1, 100)], 0))

    def test_money_taken_by_hand_is_not_put_on_a_paid_order(self):
        self.top_up(100, month(1))
        self.sale(1, 100, month(2))
        self.book(-50, month(3))
        self.assertEqual(self.owed(), ([], 50))

    def test_money_taken_by_hand_before_and_after_an_unpaid_order(self):
        self.book(-50, month(1))
        self.sale(1, 100, month(2))
        self.book(-20, month(3))
        self.assertEqual(self.owed(), ([(1, 100)], 70))
        self.top_up(60, month(4))  # pays the oldest first
        self.assertEqual(self.owed(), ([(1, 90)], 20))

    def test_a_mistake_corrected_by_hand_is_not_a_debt_of_its_own(self):
        self.sale(1, 100, month(1))
        self.book(-50, month(2))
        self.book(50, month(3))
        self.assertEqual(self.owed(), ([(1, 100)], 0))

    def test_an_old_payment_without_its_record_is_not_money_given_by_hand(self):
        self.book(50, month(1), TransactionType.payment)
        self.sale(1, 100, month(2))
        self.book(-20, month(3))
        self.assertEqual(self.owed(), ([(1, 50)], 20))

    def test_the_order_of_a_reversed_payment_is_unpaid_again(self):
        self.sale(1, 100, month(1))
        payment = self.top_up(100, month(1), order_id=1)
        commerce.reverse_payment(self.db, payment, admin="boss", reason="not received")
        self.db.refresh(self.user)
        self.assertEqual(self.owed(), ([(1, 100)], 0))


class SettleTest(SettleCase):
    def setUp(self):
        super().setUp()
        self.top_up(150, month(1))
        for number in (1, 2, 3):
            self.sale(number, 100, month(number + 1))
        self.before = datetime.utcnow()

    def payments(self):
        return (
            self.db.query(Payment)
            .filter(Payment.order_id.isnot(None))
            .order_by(Payment.order_id)
            .all()
        )

    def test_one_payment_for_each_order_on_its_own_day(self):
        answer = self.settle(payment_account_id=5, method=PaymentMethod.online)
        self.assertEqual(answer, {"settled": 150, "payments": 2})
        self.assertBalance(0)
        self.assertEqual(
            [(p.order_id, p.total, p.paid_at) for p in self.payments()],
            [(2, 50, month(3)), (3, 100, month(4))],
        )
        for payment in self.payments():
            credit = self.db.query(Transaction).filter_by(payment_id=payment.id).one()
            self.assertEqual(credit.created_at, payment.paid_at)
            self.assertEqual(credit.amount, payment.total)
            self.assertEqual(credit.type, TransactionType.payment)
            self.assertEqual(credit.created_by, "boss")
            self.assertEqual(credit.payment_account_id, 5)
            self.assertEqual(payment.payment_account_id, 5)
            self.assertEqual(payment.method, PaymentMethod.online)
            self.assertEqual(payment.status, PaymentStatus.paid)
            self.assertEqual((payment.verify, payment.verified_by), (True, "boss"))
            # the real day stays readable
            self.assertGreaterEqual(payment.created_at, self.before)
            entry = self.db.query(ActivityLog).filter_by(payment_id=payment.id).one()
            self.assertEqual(entry.action, "payment.paid")
            self.assertGreaterEqual(entry.created_at, self.before)

    def test_the_money_is_received_in_the_month_of_the_order(self):
        self.settle()
        for start, received in ((month(3), 50), (month(4), 100), (month(5), 0)):
            end = start.replace(month=start.month + 1)
            report = get_money_report(self.db, start, end)
            self.assertEqual(report["received"], received)
        self.assertEqual(get_money_report(self.db, self.before, None)["change"], 0)

    def test_the_customer_hears_it_once(self):
        self.settle()
        self.notice.assert_called_once()
        self.assertIn("150", self.notice.call_args.kwargs["message"])

    def refused(self, status, *args, **fields):
        with self.assertRaises(HTTPException) as caught:
            self.settle(*args, **fields)
        self.assertEqual(caught.exception.status_code, status)
        self.notice.assert_not_called()

    def test_a_second_click_records_nothing(self):
        seen = self.owed()[0]
        self.settle(seen)
        self.notice.reset_mock()
        self.refused(409, seen)
        self.assertEqual(len(self.payments()), 2)
        self.assertBalance(0)

    def test_a_debt_that_changed_meanwhile_records_nothing(self):
        seen = self.owed()[0]
        self.top_up(20, month(5))
        self.refused(409, seen)
        self.assertEqual(self.payments(), [])
        self.assertBalance(-130)

    def test_a_payment_that_was_recorded_by_hand_meanwhile(self):
        """The debt is the same as before, but it is on another order now."""
        seen = self.owed()[0]
        self.top_up(100, month(5), order_id=3)
        self.sale(4, 100, month(6))
        self.refused(409, seen)

    def test_all_or_nothing(self):
        seen = self.owed()[0]
        real = commerce._record_payment
        calls = []

        def fail_second(*args, **kwargs):
            calls.append(1)
            if len(calls) == 2:
                raise RuntimeError("no")
            return real(*args, **kwargs)

        with patch.object(commerce, "_record_payment", fail_second):
            with self.assertRaises(RuntimeError):
                self.settle(seen)
        self.assertEqual(self.payments(), [])
        self.assertBalance(-150)
        self.notice.assert_not_called()

    def test_debt_without_an_order_stays_and_is_not_offered_again(self):
        self.book(-40, month(6))
        self.settle()
        self.assertBalance(-40)
        self.assertEqual(self.owed(), ([], 40))

    def test_a_reversed_settlement_can_be_done_again(self):
        self.settle()
        last = self.payments()[-1]
        commerce.reverse_payment(self.db, last, admin="boss", reason="not received")
        self.db.refresh(self.user)
        self.assertEqual(self.owed(), ([(3, 100)], 0))

    def test_unknown_customer_and_bank_account(self):
        self.refused(404, payment_account_id=99)
        with self.assertRaises(HTTPException) as caught:
            commerce_router.preview_settle_debt(user_id=9, db=self.db, admin=BOSS)
        self.assertEqual(caught.exception.status_code, 404)

    def test_nothing_to_settle_is_refused(self):
        with self.assertRaises(ValidationError):
            DebtSettle(orders=[])

    def test_another_customer_is_not_touched(self):
        self.db.add(User(id=2, username="other", balance=-10))
        self.db.commit()
        self.settle()
        self.assertEqual(self.db.get(User, 2).balance, -10)


if __name__ == "__main__":
    unittest.main()
