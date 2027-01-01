"""The messages about a service that ends, when automatic renewal has a part in it."""

import html
import json
from typing import Optional, Tuple

from src import messages
from src.accounts.models import Account
from src.commerce.auto_renew import Check, State
from src.commerce.models import Service
from src.notification.service import renew_keyboard
from src.telegram.user import captions, discount_messages
from src.topup import resume

TEXTS = {
    State.renewed: messages.AUTO_RENEW_DONE,
    State.low: messages.AUTO_RENEW_LOW,
    State.price_up: messages.AUTO_RENEW_PRICE_UP,
    State.not_sold: messages.AUTO_RENEW_NOT_SOLD,
    State.too_soon: messages.AUTO_RENEW_TOO_SOON,
}

WILL = {
    State.ready: messages.AUTO_RENEW_WILL,
    State.low: messages.AUTO_RENEW_WILL_LOW,
    State.price_up: messages.AUTO_RENEW_WILL_PRICE,
    State.not_sold: messages.AUTO_RENEW_WILL_NOT,
}


def _fill(template: str, result: Check, **extra) -> str:
    service = result.service
    return template.format(
        plan=html.escape((service and service.name) or captions.NO_NAME),
        missing=f"{result.missing:,}",
        accepted=f"{result.accepted:,}",
        price=f"{result.price:,}",
        **extra,
    )


def _button(text: str, data: str) -> str:
    return json.dumps([[{"text": text, "callback_data": data}]])


def _topup(account: Account, service: Service) -> str:
    return _button(
        discount_messages.BTN_TOPUP,
        resume.START_PREFIX + f"{service.id}:{account.id}",
    )


def ended(account: Account, result: Check, due: str) -> Tuple[str, Optional[str]]:
    """The text, and the keyboard as NotificationCreate takes it."""
    service = result.service
    text = _fill(
        messages.AUTO_RENEW_ENDED + TEXTS[result.state],
        result,
        service_title=html.escape(account.service_title or captions.NO_NAME),
        id=account.email,
        due=due,
    )
    if result.state == State.renewed:
        return text, None
    if result.state == State.low:
        return text, _topup(account, service)
    if result.state == State.price_up:
        return text, _button(
            messages.RENEW_SERVICE_BUTTON,
            f"buy_service_step_1:{service.id}:{account.id}",
        )
    return text, renew_keyboard(account)


def reminder(account: Account, result: Check, lead: str) -> Tuple[str, Optional[str]]:
    """Before the service ends: `lead`, what will happen, and the keyboard."""
    # the lead holds the customer's title: never format it again
    text = lead + _fill(WILL[result.state], result)
    if result.state == State.low:
        return text, _topup(account, result.service)
    if result.state == State.not_sold:
        return text, renew_keyboard(account)
    return text, _button(messages.BTN_AUTO_RENEW, f"auto_renew:{account.id}")
