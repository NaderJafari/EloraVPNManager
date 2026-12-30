"""The message of a service that ended, when automatic renewal had a part in it."""

import html
import json
from typing import Optional, Tuple

from src import messages
from src.accounts.models import Account
from src.commerce.auto_renew import Check, State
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


def ended(account: Account, result: Check, due: str) -> Tuple[str, Optional[str]]:
    """The text, and the keyboard as NotificationCreate takes it."""
    service = result.service
    text = (messages.AUTO_RENEW_ENDED + TEXTS[result.state]).format(
        service_title=html.escape(account.service_title or captions.NO_NAME),
        id=account.email,
        due=due,
        plan=html.escape((service and service.name) or captions.NO_NAME),
        missing=f"{result.missing:,}",
        accepted=f"{result.accepted:,}",
        price=f"{result.price:,}",
    )
    if result.state == State.renewed:
        return text, None
    if result.state == State.low:
        button = {
            "text": discount_messages.BTN_TOPUP,
            "callback_data": resume.START_PREFIX + f"{service.id}:{account.id}",
        }
    elif result.state == State.price_up:
        button = {
            "text": messages.RENEW_SERVICE_BUTTON,
            "callback_data": f"buy_service_step_1:{service.id}:{account.id}",
        }
    else:
        return text, renew_keyboard(account)
    return text, json.dumps([[button]])
