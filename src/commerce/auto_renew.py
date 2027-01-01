"""Automatic renewal: the same package bought from the balance when a service ends."""

from datetime import datetime, timedelta
from enum import Enum
from typing import List, NamedTuple, Optional, Tuple

from sqlalchemy.orm import Session

from src import config
from src.accounts.models import Account
from src.activity.service import record, record_now
from src.commerce.exc import (
    NoEnoughBalanceError,
    PriceChangedError,
    ReserveAlreadyExistsError,
)
from src.commerce.models import Order, Service
from src.commerce.schemas import OrderCreate, OrderStatus
from src.commerce.service import create_order, get_reserved_order, get_service
from src.config_setting.service import get_setting
from src.logger import logger
from src.users.models import User

SETTING = "AUTO_RENEW_ENABLED"  # 1 = on; anything else, or missing = off
REPEAT_LIMIT = timedelta(hours=24)


class State(str, Enum):
    ready = "ready"  # it can be bought now
    renewed = "renewed"  # charge() bought it
    low = "low"
    price_up = "price_up"
    not_sold = "not_sold"
    too_soon = "too_soon"


class Check(NamedTuple):
    state: State
    service: Optional[Service]
    price: int  # what it costs now
    accepted: int
    missing: int  # 0 unless low


def enabled(db: Session) -> bool:
    # never cast with bool: bool("False") is True
    return get_setting(db, SETTING, int) == 1


def price_of(service: Service) -> int:
    return max(0, (service.price or 0) - (service.discount or 0))


def last_package(db: Session, account_id: int) -> Optional[Service]:
    row = (
        db.query(Order.service_id)
        .filter(
            Order.account_id == account_id,
            Order.status.in_((OrderStatus.paid, OrderStatus.completed)),
            Order.service_id.isnot(None),
        )
        .order_by(Order.created_at.desc(), Order.id.desc())
        .first()
    )
    return None if row is None else get_service(db, row.service_id)


def can_offer(db: Session, account: Account) -> bool:
    if not (enabled(db) and account.enable) or account.is_test:
        return False
    service = last_package(db, account.id)
    return bool(service and service.enable and service.id != config.TEST_SERVICE_ID)


def turn_on(db: Session, account: Account, service_id: int, price: int) -> bool:
    """False when it cannot be offered, or the package or price shown is old."""
    if not can_offer(db, account):
        return False
    service = last_package(db, account.id)
    if service.id != service_id or price_of(service) != price:
        return False
    account.auto_renew_service_id = service_id
    account.auto_renew_price = price
    record(
        db,
        "account.auto_renew_on",
        user_id=account.user_id,
        account_id=account.id,
        summary=f"Automatic renewal turned on for account {account.id}",
        details={"service_id": service_id, "price": price},
    )
    db.commit()
    return True


def _clear(db: Session, account: Account, reason: str) -> None:
    account.auto_renew_service_id = None
    account.auto_renew_price = None
    record(
        db,
        "account.auto_renew_off",
        user_id=account.user_id,
        account_id=account.id,
        summary=f"Automatic renewal turned off for account {account.id}",
        details={"reason": reason},
    )


def turn_off(db: Session, account: Account, reason: str) -> bool:
    if account.auto_renew_service_id is None:
        return False
    _clear(db, account, reason)
    db.commit()
    return True


def check(db: Session, account: Account) -> Optional[Check]:
    """What a renewal would do now; None when none is wanted or allowed."""
    if (
        account.auto_renew_service_id is None
        or account.is_test
        or not enabled(db)
        or get_reserved_order(db, account.id)
    ):
        return None
    # the review job's session keeps what it loaded minutes ago
    db.refresh(account.user)
    if account.user.banned:
        return None
    service = (
        db.query(Service)
        .populate_existing()
        .filter(Service.id == account.auto_renew_service_id)
        .first()
    )
    accepted = account.auto_renew_price or 0
    price = price_of(service) if service else 0
    missing = 0
    if service is None or not service.enable:
        state = State.not_sold
    elif price > accepted:
        state = State.price_up
    elif price and price > (account.user.balance or 0):  # free needs no balance
        state = State.low
        missing = price - (account.user.balance or 0)
    else:
        state = State.ready
    return Check(state, service, price, accepted, missing)


def has_ended(account: Account) -> bool:
    """Its time or its data is over, by the clock of the review job."""
    if account.expired_at and account.expired_at <= datetime.utcnow():
        return True
    return (account.used_traffic or 0) >= (account.data_limit or 0) > 0


def waiting(db: Session, chat_id: int) -> Optional[Tuple[int, int]]:
    """(service_id, account_id) of this customer's ended service that ended first
    and could be renewed now."""
    if not enabled(db):
        return None
    accounts = (
        db.query(Account)
        .join(Account.user)
        .filter(
            User.telegram_chat_id == chat_id,
            Account.enable.is_(False),
            Account.disabled_by_ban.is_(False),
        )
        .order_by(Account.expired_at)
        .all()
    )
    for account in accounts:
        # one turned off early, by an operator or a refund, has not ended
        if has_ended(account):
            found = check(db, account)
            if found is not None and found.state == State.ready:
                return found.service.id, account.id
    return None


def _started_lately(db: Session, account_id: int) -> bool:
    """Any order, not only the newest: a reserve starts long after it was created."""
    return (
        db.query(Order.id)
        .filter(
            Order.account_id == account_id,
            Order.status == OrderStatus.completed,
            Order.delivery_started_at > datetime.utcnow() - REPEAT_LIMIT,
        )
        .first()
        is not None
    )


def _buy(db: Session, account: Account, found: Check) -> Optional[Check]:
    # saved, or rolled back, together with the order
    record(
        db,
        "account.auto_renewed",
        user_id=account.user_id,
        account_id=account.id,
        summary=f"Account {account.email} renewed automatically",
        details={"service_id": found.service.id, "price": found.price},
    )
    try:
        create_order(
            db,
            account.user,
            OrderCreate(user_id=account.user_id, status=OrderStatus.paid),
            db_account=account,
            db_service=found.service,
            max_payable=found.accepted,
        )
    except (NoEnoughBalanceError, PriceChangedError):
        # it changed since the check: say what is true now
        again = check(db, account)
        if again is not None and again.state == State.ready:
            raise
        return again
    return found._replace(state=State.renewed)


def charge(db: Session, account: Account) -> Optional[Check]:
    """Buy the package of a service that ends, if that is agreed and possible.

    None: automatic renewal has no part in it, send the usual message. Never raises:
    an error here must not keep an ended service on.
    """
    # a rollback expires the account, and the error below still needs these
    account_id, user_id = account.id, account.user_id
    try:
        if account.auto_renew_service_id is not None:
            # the job read it earlier. Locked until the order is saved, so a refund or
            # a turn-off comes before the purchase or after it, never in between
            db.refresh(account, with_for_update={"key_share": True})
            if not account.enable or not has_ended(account):
                return None
        result = check(db, account)
        if result is not None and result.state == State.ready:
            if _started_lately(db, account_id):
                result = result._replace(state=State.too_soon)
            else:
                result = _buy(db, account, result)
        if result is None or result.state == State.renewed:
            return result
        reason = result.state.value
        if result.state in (State.price_up, State.not_sold):
            _clear(db, account, reason)
        record(
            db,
            "account.auto_renew_failed",
            user_id=user_id,
            account_id=account_id,
            result="failed",
            summary=f"Account {account.email} not renewed automatically",
            details={"reason": reason},
        )
        db.commit()
        return result
    except ReserveAlreadyExistsError:
        return None
    except Exception as error:
        db.rollback()
        logger.error(
            f"Automatic renewal: error for account {account_id}: {type(error).__name__}"
        )
        try:
            if get_reserved_order(db, account_id):
                return None  # the purchase was saved before the error
        except Exception:
            db.rollback()  # leave the session usable
        record_now(
            "account.auto_renew_failed",
            db=db,
            user_id=user_id,
            account_id=account_id,
            result="failed",
            summary=f"Account {account_id} not renewed automatically",
            details={"reason": "error"},
        )
        return None


def package_changed(db: Session, account_id: int, service_id: Optional[int]) -> None:
    """The customer agreed to another package. The caller commits."""
    if not account_id or service_id is None:
        return
    account = db.get(Account, account_id)
    if account and account.auto_renew_service_id not in (None, service_id):
        _clear(db, account, "package changed")


def package_smaller(db: Session, service_id: int) -> List[Account]:
    """These customers agreed to more than the package gives now. The caller commits."""
    accounts = (
        db.query(Account)
        .filter(Account.auto_renew_service_id == service_id)
        .order_by(Account.id)
        # as in charge(): the purchase comes before this or not at all
        .populate_existing()
        .with_for_update(key_share=True)
        .all()
    )
    for account in accounts:
        _clear(db, account, "package smaller")
    return accounts


def switched_on(db: Session, account: Account) -> bool:
    """An operator turned a service on. One that has ended would be charged within a
    minute, perhaps long after its end. True: renewal is off now. The caller commits."""
    if account.auto_renew_service_id is None or not has_ended(account):
        return False
    _clear(db, account, "operator")
    return True
