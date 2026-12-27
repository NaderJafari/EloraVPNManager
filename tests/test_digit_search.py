"""A search finds a text whatever kind of digits it was typed or saved with."""

import unittest

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

import src.accounts.service as account_service
import src.users.service as user_service
from src.accounts.models import Account
from src.database import Base
from src.users.models import User


class DigitSearchTest(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite:///:memory:")
        Base.metadata.create_all(engine, tables=[User.__table__, Account.__table__])
        self.db = sessionmaker(bind=engine)()
        self.addCleanup(self.db.close)
        titles = ["۵۰گیگ", "50گیگ", "٥٠گیگ", "۶۰گیگ"]
        for i, title in enumerate(titles, 1):
            self.db.add(User(id=i, username=f"user_{i}", first_name=title))
            self.db.add(
                Account(
                    id=i,
                    user_id=i,
                    host_zone_id=1,
                    uuid=f"00000000-0000-4000-8000-{i:012d}",
                    email=f"acc-{i}",
                    user_title=title,
                )
            )
        self.db.commit()

    def test_every_kind_finds_every_kind(self):
        for q in ("50گیگ", "۵۰گیگ", "٥٠گیگ"):
            with self.subTest(q):
                accounts, total = account_service.get_accounts(self.db, q=q)
                self.assertEqual({row.id for row in accounts}, {1, 2, 3})
                self.assertEqual(total, 3)
                users = self.db.query(User).filter(user_service.matches(q)).all()
                self.assertEqual({row.id for row in users}, {1, 2, 3})

    def test_a_text_with_two_kinds_of_digits_is_found_as_it_is(self):
        self.db.get(Account, 4).user_title = "user5 ۳ روز"
        self.db.commit()
        accounts, _ = account_service.get_accounts(self.db, q="user5 ۳")
        self.assertEqual([row.id for row in accounts], [4])


if __name__ == "__main__":
    unittest.main()
