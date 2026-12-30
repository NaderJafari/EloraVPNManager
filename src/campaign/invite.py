import re

from sqlalchemy.orm import Session

from src import config
from src.config_setting import service as config_setting_service
from src.exc import EloraApplicationError


class InviteNotConfiguredError(EloraApplicationError):
    pass


def invite_link(bot_user_name: str, user_id: int) -> str:
    return f"https://t.me/{bot_user_name.lstrip('@')}?start={user_id}"


def bot_user_name(db: Session) -> str:
    # read the DB each time: config.BOT_USER_NAME is frozen at startup
    name = config_setting_service.get_setting(db, "BOT_USER_NAME")
    name = str(name or config.BOT_USER_NAME or "").strip().lstrip("@")
    # a pasted URL or stray text would break every customer's link
    return name if re.fullmatch(r"[A-Za-z0-9_]{5,32}", name) else ""
