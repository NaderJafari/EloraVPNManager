import unittest
from datetime import datetime
from unittest.mock import patch

from fastapi import HTTPException
from sqlalchemy.orm import sessionmaker

from src.commerce import router, service
from src.commerce.models import PaymentAccount
from src.commerce.schemas import PaymentAccountModify
from tests.topup_db import make_engine


class TestPaymentAccountSort(unittest.TestCase):
    def setUp(self):
        self.db = sessionmaker(bind=make_engine())()
        for id_, created, modified in ((1, 2, 5), (2, 1, 6), (3, 3, 4)):
            self.db.add(
                PaymentAccount(
                    id=id_,
                    created_at=datetime(2026, 1, created),
                    modified_at=datetime(2026, 1, modified),
                )
            )
        self.db.commit()
        self.addCleanup(self.db.close)

    def test_each_order(self):
        for name, ids in (
            ("created", [2, 1, 3]),
            ("-created", [3, 1, 2]),
            ("modified", [3, 1, 2]),
            ("-modified", [2, 1, 3]),
        ):
            with self.subTest(name):
                rows, total = service.get_payment_accounts(
                    self.db, sort=service.PaymentAccountSortingOptions[name]
                )
                self.assertEqual([row.id for row in rows], ids)
                self.assertEqual(total, 3)

    def edit(self, account_id, **fields):
        body = PaymentAccountModify(
            **{
                "card_number": f"{account_id:016d}",
                "bank_name": f"Bank {account_id}",
                "owner_name": "Ali",
                "owner_family": "Rezaei",
                "shaba": None,
                **fields,
            }
        )
        with (
            patch.object(router.audit, "record"),
            patch.object(service, "_record_payment_account"),
        ):
            return router.modify_payment_account(
                account_id, body, db=self.db, admin=type("A", (), {"id": 1}), ip=""
            )

    def test_two_accounts_without_optional_numbers(self):
        self.edit(1, account_number=None)
        self.assertIsNone(self.edit(2, account_number=None).account_number)

    def test_a_taken_card_number_is_refused(self):
        self.edit(1)
        with self.assertRaises(HTTPException) as refused:
            self.edit(2, card_number=f"{1:016d}")
        self.assertEqual(refused.exception.status_code, 409)


if __name__ == "__main__":
    unittest.main()
