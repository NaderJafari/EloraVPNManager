"""The customer's switch for automatic renewal of one service."""

import html
from typing import Callable, List, Optional

from telebot import types
from telebot.apihelper import ApiTelegramException

from src import messages as texts
from src.activity.bot import failed
from src.commerce.auto_renew import State
from src.logger import logger
from src.telegram import bot, utils
from src.telegram.user import captions, messages


def _numbers(data: str, count: int) -> Optional[List[int]]:
    """`count` numbers after the button's name; button data can be forged."""
    parts = data.split(":")[1:]
    if len(parts) == count and all(
        p.isascii() and p.isdecimal() and len(p) < 19 for p in parts
    ):
        return [int(p) for p in parts]
    return None


def _show(call, account_id: int, text: str, *buttons) -> None:
    keyboard = types.InlineKeyboardMarkup(row_width=1)
    for label, data in buttons + ((captions.RETURN, f"account_detail:{account_id}"),):
        keyboard.add(types.InlineKeyboardButton(text=label, callback_data=data))
    utils.edit_or_send(call, text, keyboard)


def _page(call, account_id: int) -> Optional[str]:
    """Show where automatic renewal stands; the returned text is an alert."""
    view = utils.auto_renew_view(call.from_user, account_id)
    if view is None:
        return None
    off = (texts.BTN_AUTO_RENEW_NO, f"auto_renew_off:{account_id}")
    plan = html.escape(view.plan or captions.NO_NAME)
    if not view.offer:
        if not view.on:
            return texts.AUTO_RENEW_UNAVAILABLE
        text = (
            texts.AUTO_RENEW_WILL_NOT.format(plan=plan)
            if view.state == State.not_sold
            else texts.AUTO_RENEW_UNAVAILABLE
        )
        return _show(call, account_id, text, off)

    values = dict(
        service_title=html.escape(view.service_title or captions.NO_NAME),
        plan=plan,
        price=f"{view.price:,}",
    )
    if view.accepted is not None and view.price <= view.accepted:
        text = texts.AUTO_RENEW_ON.format(balance=f"{view.balance:,}", **values)
        return _show(call, account_id, text, off)

    yes = (
        texts.BTN_AUTO_RENEW_YES,
        f"auto_renew_ok:{account_id}:{view.service_id}:{view.price}",
    )
    buttons = (yes, off) if view.on else (yes,)
    _show(call, account_id, texts.AUTO_RENEW_ASK.format(**values), *buttons)


def _tap(call, action: Callable[[], Optional[str]]) -> None:
    alert = None
    try:
        alert = action()
    except ApiTelegramException as error:
        if "message is not modified" not in str(error):
            failed(error)
            logger.warning(utils.safe_error_text(error))
            alert = messages.REFRESH_FAILED
    except Exception as error:
        failed(error)
        logger.error(f"Automatic renewal page: {utils.safe_error_text(error)}")
        alert = messages.REFRESH_FAILED
    bot.answer_callback_query(
        callback_query_id=call.id, text=alert, show_alert=alert is not None
    )


@bot.callback_query_handler(
    func=lambda call: call.data.startswith("auto_renew:"), is_subscribed_user=True
)
def auto_renew_page(call: types.CallbackQuery):
    ids = _numbers(call.data, 1)
    _tap(call, lambda: ids and _page(call, *ids))


@bot.callback_query_handler(
    func=lambda call: call.data.startswith("auto_renew_ok:"), is_subscribed_user=True
)
def auto_renew_yes(call: types.CallbackQuery):
    ids = _numbers(call.data, 3)

    def action():
        # refused (an old price or package) shows the page with what is true now
        utils.turn_on_own_auto_renew(call.from_user, *ids)
        return _page(call, ids[0])

    _tap(call, lambda: ids and action())


@bot.callback_query_handler(
    func=lambda call: call.data.startswith("auto_renew_off:"), is_subscribed_user=True
)
def auto_renew_no(call: types.CallbackQuery):
    ids = _numbers(call.data, 1)

    def action():
        if utils.turn_off_own_auto_renew(call.from_user, *ids):
            _show(call, ids[0], texts.AUTO_RENEW_OFF)

    _tap(call, lambda: ids and action())
