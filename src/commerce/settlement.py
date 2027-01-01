"""Settle a customer's debt: one payment for each unpaid order, dated by the order.

The money report counts a transaction on its own date, so the credit gets the date
of the charge it pays. The payment row and the activity log keep the real day.
"""

from datetime import datetime
from typing import List, Optional

from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session

from src import messages
from src.commerce import service as commerce_service
from src.commerce.exc import DebtChangedError
from src.commerce.models import Order, Payment, PaymentAccount, Service, Transaction
from src.commerce.schemas import DebtSettle, PaymentStatus, TransactionType
from src.notification.schemas import NotificationType
from src.users.models import User


def get_settlement(db: Session, db_user: User, lock: bool = False) -> dict:
    """What the debt was made by, newest first: orders, or money taken by hand.

    An order is paid first by the payments linked to it. Other money went to the
    oldest charges, so what is still owed is on the newest ones.
    """
    query = db.query(User.balance).filter(User.id == db_user.id)
    if lock:
        # key_share: other rows of the customer may still be added meanwhile
        query = query.with_for_update(key_share=True)
    debt = max(0, -(query.scalar() or 0))
    left = debt
    orders = []
    charges = _charged_orders(db, db_user.id) + _taken_by_hand(db, db_user.id)
    # rows without a date are older than everything else
    charges.sort(key=lambda row: row["charged_at"] or datetime.min, reverse=True)
    for row in charges if debt else []:
        amount = min(left, row.pop("unpaid"))
        if amount <= 0:
            continue
        left -= amount
        if row["order_id"]:
            orders.append({**row, "amount": amount})
    return {
        "debt": debt,
        "without_order": debt - sum(row["amount"] for row in orders),
        "orders": orders,
    }


def _taken_by_hand(db: Session, user_id: int) -> List[dict]:
    """Money taken without an order. What was given by hand pays for it first.

    A reversed payment is not in here: its order is what is unpaid again.
    """
    rows = (
        db.query(Transaction.created_at, Transaction.amount)
        .filter(
            Transaction.user_id == user_id,
            Transaction.order_id.is_(None),
            Transaction.payment_id.is_(None),
            Transaction.reverses_transaction_id.is_(None),
            # an old payment may have lost its record; it is still a payment
            or_(Transaction.amount < 0, Transaction.type != TransactionType.payment),
        )
        .order_by(Transaction.id.desc())
        .all()
    )
    left = max(0, -sum(row.amount or 0 for row in rows))
    taken = []
    for row in rows:
        unpaid = min(left, max(0, -(row.amount or 0)))
        left -= unpaid
        taken.append({"order_id": None, "charged_at": row.created_at, "unpaid": unpaid})
    return taken


def _charged_orders(db: Session, user_id: int) -> List[dict]:
    """Orders with money still charged on them, and what their own payments covered."""
    paid = (
        db.query(Payment.order_id, func.sum(Payment.total).label("total"))
        .filter(Payment.user_id == user_id, Payment.status == PaymentStatus.paid)
        .group_by(Payment.order_id)
        .subquery()
    )
    charge = (
        db.query(
            Transaction.order_id,
            func.sum(-Transaction.amount).label("total"),
            func.min(case((Transaction.amount < 0, Transaction.created_at))).label(
                "at"
            ),
        )
        .filter(Transaction.user_id == user_id, Transaction.order_id.isnot(None))
        .group_by(Transaction.order_id)
        .subquery()
    )
    charged_at = func.coalesce(charge.c.at, Order.created_at)
    rows = (
        db.query(
            Order.id,
            Service.name,
            charged_at.label("charged_at"),
            charge.c.total.label("charged"),
            func.coalesce(paid.c.total, 0).label("paid"),
        )
        .join(charge, charge.c.order_id == Order.id)
        .outerjoin(paid, paid.c.order_id == Order.id)
        .outerjoin(Service, Service.id == Order.service_id)
        .filter(charge.c.total > 0)
    )
    # int: PostgreSQL answers a sum as Decimal
    return [
        {
            "order_id": row.id,
            "service_name": row.name,
            "charged_at": row.charged_at,
            "price": int(row.charged),
            "unpaid": int(row.charged) - int(row.paid),
        }
        for row in rows.order_by(Order.id.desc())
    ]


def settle_debt(
    db: Session,
    db_user: User,
    data: DebtSettle,
    db_payment_account: Optional[PaymentAccount] = None,
    admin: Optional[str] = None,
) -> dict:
    """Record the payments the admin saw, all or nothing, and tell the customer once."""
    try:
        plan = get_settlement(db, db_user, lock=True)
        # also what stops a second click: nothing is owed on these orders any more
        seen = [(row.order_id, row.amount) for row in data.orders]
        if seen != [(row["order_id"], row["amount"]) for row in plan["orders"]]:
            raise DebtChangedError()

        for row in plan["orders"]:
            when = row["charged_at"] or datetime.utcnow()
            db_payment = Payment(
                user_id=db_user.id,
                order_id=row["order_id"],
                payment_account_id=(
                    None if db_payment_account is None else db_payment_account.id
                ),
                paid_at=when,
                status=PaymentStatus.paid,
                method=data.method,
                total=row["amount"],
            )
            db_payment.set_verify(True, admin)
            db.add(db_payment)
            db.flush()
            db.add(
                Transaction(
                    user_id=db_user.id,
                    payment_id=db_payment.id,
                    payment_account_id=db_payment.payment_account_id,
                    description=messages.PAYMENT_PAID_DESCRIPTION.format(
                        method=messages.PAYMENT_METHODS[data.method.value],
                        id=db_payment.id,
                    ),
                    amount=row["amount"],
                    type=TransactionType.payment,
                    created_by=admin,
                    created_at=when,
                )
            )
            commerce_service._record_payment(
                db,
                "payment.paid",
                db_payment,
                row["amount"],
                details={"debt_settled": True, "paid_at": when},
            )
        settled = plan["debt"] - plan["without_order"]
        commerce_service._change_balance(db, db_user.id, settled)
        db.commit()
    except Exception:
        db.rollback()
        raise
    commerce_service._refresh_committed(db, db_user)
    commerce_service._send_notification(
        db=db,
        db_user=db_user,
        type_=NotificationType.transaction,
        message=messages.DEBT_SETTLED_NOTIFICATION.format(
            amount=f"{settled:,}", balance=db_user.balance_readable
        ),
    )
    return {"settled": settled, "payments": len(plan["orders"])}
