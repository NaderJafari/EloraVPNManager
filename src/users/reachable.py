"""Whether Telegram still delivers to a customer.

A customer cannot be reached after blocking the bot or deleting the Telegram account.
Only Telegram knows this, and it says so when a message is sent.
"""

from datetime import datetime

from sqlalchemy.orm import Session

from src.users.models import User


def set_reachable(db: Session, telegram_chat_id: int, reachable: bool) -> None:
    """Remember it for the customer of this chat. The caller commits."""
    since = User.telegram_unreachable_at
    db.query(User).filter(
        User.telegram_chat_id == telegram_chat_id,
        since.isnot(None) if reachable else since.is_(None),
    ).update(
        {
            since: None if reachable else datetime.utcnow(),
            # nobody edited the customer
            User.modified_at: User.modified_at,
        },
        synchronize_session=False,
    )
