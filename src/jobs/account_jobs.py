import html
import time
from datetime import datetime, timedelta
from typing import Dict, Iterator, List, Optional

from src import scheduler, config
from src.logger import logger
from src.activity.actor import as_job
from src.activity.service import record
from src.accounts.models import Account
from src.accounts.service import (
    get_accounts,
    update_account_status,
    remove_account,
    get_account_by_email,
)
from src.commerce import auto_renew
from src.commerce.service import get_reserved_order
from src.database import GetDB
from src.hosts.service import get_host
from src.inbounds.accounts import (
    answers,
    apply_flow,
    count_traffic,
    elora_clients,
    one_at_a_time,
    save_addresses,
    sign_in,
    still_on,
    turn_off_waiting,
)
from src.inbounds.keys import (
    TUNNELS,
    client_key,
    has_accounts,
    is_derived,
    is_wrong,
    params_of,
)
from src.inbounds.refresh import (
    NO_ANSWER,
    apply_list,
    apply_reply,
    contact_error,
    find_row,
    on_node,
    record_contact,
)
from src.inbounds.models import Inbound
from src.inbounds.service import get_inbounds
from src.middleware.x_ui import XUI, XUIAuthenticationError
from src.messages import (
    REMOVAL_WARNING_NOTIFICATION,
    USER_NOTIFICATION_ACCOUNT_EXPIRED_RESERVE,
)
from src.notification.auto_renew import ended
from src.notification.models import Notification
from src.notification.schemas import (
    NotificationCreate,
    NotificationStatus,
    NotificationType,
)
from src.notification.service import create_notification, renew_keyboard
from src.telegram.user import messages, captions
from src.users.models import User

KEY_SECONDS = 20  # for the new keys of one inbound in one run, one request each
# by inbound id: the client whose key was sent last. The next run starts after it, else
# the same slow ones could use up the time of every run
_last_tried: Dict[int, str] = {}


def _close_xui_cache(cache: Dict[int, Optional[XUI]]) -> None:
    for xui in cache.values():
        close_fn = getattr(xui, "close", None)
        if callable(close_fn):
            close_fn()


def _get_xui_for_host(
    db,
    host_id: int,
    cache: Dict[int, Optional[XUI]],
    host_obj=None,
    errors: Optional[Dict[int, Optional[str]]] = None,
) -> Optional[XUI]:
    """`errors` gets the text for the admin when the sign-in fails."""
    if host_id in cache:
        return cache[host_id]

    host = host_obj if host_obj is not None else get_host(db, host_id)
    if not host or not host.enable:
        cache[host_id] = None
        return None

    try:
        # with less time a slow host would drop out
        xui = sign_in(host, sign_in_seconds=config.X_UI_REQUEST_TIMEOUT)
        cache[host_id] = xui
        return xui
    except Exception as error:
        # any other text can quote the API token or the panel path
        ours = isinstance(error, XUIAuthenticationError)
        logger.error(
            f"Could not connect to host {host.name}: "
            f"{error if ours else type(error).__name__}"
        )
        if errors is not None:
            errors[host_id] = contact_error(error)
        cache[host_id] = None
        return None


def _to_ask(
    inbounds: List[Inbound], cache: Dict[int, Optional[XUI]]
) -> Iterator[Inbound]:
    """Those worth waiting for the lock of their host: it is on, and it did not fail
    in this run."""
    for inbound in inbounds:
        if not inbound.host or not inbound.host.enable:
            logger.info("Skip this inbound because it is disabled.")
        elif cache.get(inbound.host_id, True) is not None:
            yield inbound


def _drop_if_dead(host_id: int, cache: Dict[int, Optional[XUI]]) -> bool:
    """After a request without an answer. A server that hangs would be waited for
    once per inbound, and all other servers with it."""
    xui = cache[host_id]
    if answers(xui):
        return False
    logger.error(f"Host {host_id} stopped answering, the next run tries it again")
    _close_xui_cache({host_id: xui})
    cache[host_id] = None
    return True


def delete_client_in_all_inbounds(db, db_account: Account) -> None:
    xui_cache: Dict[int, Optional[XUI]] = {}
    try:
        inbounds, count = get_inbounds(db=db, enable=1)
        for inbound in inbounds:
            logger.info(f"Inbound Remark: {inbound.remark}")
            logger.info(f"Inbound Id: {inbound.id}")
            logger.info(f"Inbound host ID: {inbound.host_id}")

            if not inbound.enable or not inbound.host or not inbound.host.enable:
                logger.info("Skip this inbound because it is disabled.")
                continue

            if inbound.paused:
                logger.info("Skip this inbound: missing or another type in x-ui.")
                continue

            if not has_accounts(params_of(inbound)):
                logger.info("Skip this inbound: its type has no accounts.")
                continue

            xui = _get_xui_for_host(db, inbound.host_id, xui_cache, inbound.host)
            if xui is None:
                continue

            logger.info("Host name: " + inbound.host.name)

            account_unique_email = xui.api.get_account_email_prefix(
                inbound.key, db_account.email
            )

            logger.info(f"Account id {db_account.id}, inbound key {inbound.key}")

            client_stat = xui.api.get_client_stat(email=account_unique_email)

            if client_stat is not None:
                deleted = xui.api.delete_client(email=account_unique_email)
                if not deleted:
                    logger.error("Error in delete account in this inbound!")
                    raise RuntimeError("Failed to delete client in inbound")
                else:
                    logger.info("Client Successfully deleted in this inbound!")
            else:
                logger.info("Client does not exist in this inbound yet")
    finally:
        _close_xui_cache(xui_cache)


def update_client_in_all_inbounds(
    db, db_account: Account, enable: bool = False
) -> None:
    xui_cache: Dict[int, Optional[XUI]] = {}
    try:
        inbounds, count = get_inbounds(db=db, enable=1)
        for inbound in inbounds:
            logger.info(f"Inbound Remark: {inbound.remark}")
            logger.info(f"Inbound Id: {inbound.id}")
            logger.info(f"Inbound host ID: {inbound.host_id}")

            if not inbound.enable or not inbound.host or not inbound.host.enable:
                logger.info("Skip this inbound because it is disabled.")
                continue

            if inbound.paused:
                logger.info("Skip this inbound: missing or another type in x-ui.")
                continue

            if not has_accounts(params_of(inbound)):
                logger.info("Skip this inbound: its type has no accounts.")
                continue

            xui = _get_xui_for_host(db, inbound.host_id, xui_cache, inbound.host)
            if xui is None:
                continue

            logger.info("Host name: " + inbound.host.name)

            account_unique_email = xui.api.get_account_email_prefix(
                inbound.key, db_account.email
            )

            key = client_key(params_of(inbound), db_account.uuid, account_unique_email)
            if key is None:
                logger.info("This inbound cannot have this account")
                continue

            client_stat = xui.api.get_client_stat(email=account_unique_email)

            if client_stat is not None:
                updated = xui.api.update_client(
                    inbound_id=inbound.key,
                    email=account_unique_email,
                    uuid=db_account.uuid,
                    enable=enable,
                    ip_limit=db_account.ip_limit,
                    flow=inbound.flow,
                    key=key,
                )
                if not updated:
                    logger.error(
                        f"Failed to update account {db_account.id} in inbound {inbound.key}"
                    )
            else:
                logger.info("Client does not exist in this inbound yet")
    finally:
        _close_xui_cache(xui_cache)


def _save_addresses(db, inbound: Inbound, obj: dict, clients: List[dict]) -> None:
    # a reply without settings has no clients either: it says nothing about them
    if inbound.protocol in TUNNELS and obj.get("settings"):
        save_addresses(db, inbound, clients)


def _knows_keys(inbound: Inbound, saved: Optional[dict], reply: dict) -> bool:
    """False when a key would come from old settings: `saved` is the copy from before
    this reply, and it stays the same object when the reply could not be read."""
    if inbound.settings is not saved:
        return True
    protocol = params_of(inbound)["protocol"]
    # before the first read the saved type may be another one than in x-ui
    same = reply.get("protocol") in (None, "", protocol)
    # their keys depend on the method or the domain
    return same and protocol not in ("shadowsocks", "mtproto")


def _new_key(xui: XUI, inbound: Inbound, params: dict, account: Account, client: dict):
    """The key that this client must get, or None when it can keep what it has."""
    name = client["email"]
    if name != xui.api.get_account_email_prefix(inbound.key, account.email):
        # x-ui holds one key for a client that an admin attached to more inbounds:
        # its own inbound decides, else they would replace it in turns
        if is_derived(params) or not is_wrong(params, client, {"id": account.uuid}):
            return None
    key = client_key(params, account.uuid, name)
    return key if key and is_wrong(params, client, key) else None


def clean_up_inbounds() -> None:
    logger.info("Start Cleanup Inbounds")
    start = datetime.utcnow().timestamp()

    with GetDB() as db:
        xui_cache: Dict[int, Optional[XUI]] = {}
        try:
            inbounds, count = get_inbounds(db=db, enable=1)
            # a rollback would expire them: a deleted or edited row in mid-run
            db.expunge_all()
            db.commit()  # no transaction stays open while x-ui is asked
            # the sync job keeps the settings of the others fresh
            inbounds = [i for i in inbounds if has_accounts(params_of(i))]
            for inbound in one_at_a_time(_to_ask(inbounds, xui_cache)):
                try:
                    logger.info(
                        f"Cleanup - Inbound Host: {inbound.host.name} and Inbound Remark: {inbound.remark} with key {inbound.key}"
                    )

                    xui = _get_xui_for_host(
                        db, inbound.host_id, xui_cache, inbound.host
                    )
                    if xui is None:
                        continue

                    remote_inbound = xui.api.get_inbound(inbound.key)

                    if remote_inbound is None:
                        logger.warning(
                            f"No reply for Inbound Remark: {inbound.remark} with key {inbound.key} in {inbound.host.name}"
                        )
                        _drop_if_dead(inbound.host_id, xui_cache)
                        continue

                    saved = inbound.settings
                    if not (
                        apply_reply(db, inbound, remote_inbound)
                        and still_on(db, inbound)
                    ):
                        logger.warning(
                            f"Inbound {inbound.id} is paused, off or edited meanwhile: no cleanup"
                        )
                        continue

                    if not has_accounts(params_of(inbound)):
                        continue  # known since this reply

                    knows_keys = _knows_keys(inbound, saved, remote_inbound)
                    params = params_of(inbound)
                    key_seconds = 0.0
                    clients = elora_clients(xui, xui.api.clients_in(remote_inbound))
                    if inbound.settings is not saved:
                        _save_addresses(db, inbound, remote_inbound, clients)
                    last = _last_tried.get(inbound.id)
                    emails = [client["email"] for client in clients]
                    first = emails.index(last) + 1 if last in emails else 0

                    emails_to_disable: List[str] = []
                    emails_to_enable: List[str] = []
                    emails_to_delete: List[str] = []

                    for client in clients[first:] + clients[:first]:
                        client_email = client["email"]
                        enable = bool(client.get("enable", True))
                        account_email = xui.api.get_account_real_email(client_email)
                        account = get_account_by_email(db=db, email=account_email)

                        if (
                            account is None
                            or account.host_zone_id != inbound.host.host_zone_id
                        ):
                            logger.warning(
                                f"Queue a client for deletion in inbound {inbound.key}"
                            )
                            emails_to_delete.append(client_email)
                            continue

                        # without time left it is still turned on or off below
                        key = None
                        if knows_keys and key_seconds < KEY_SECONDS:
                            key = _new_key(xui, inbound, params, account, client)
                        if key:
                            # Link replaced, or a new method or domain in x-ui. Never
                            # delete for a key: the traffic would go with the client.
                            if not still_on(db, inbound):
                                break
                            _last_tried[inbound.id] = client_email
                            began = time.monotonic()
                            updated = xui.api.update_client(
                                inbound_id=inbound.key,
                                email=client_email,
                                uuid=account.uuid,
                                enable=account.enable,
                                ip_limit=account.ip_limit,
                                flow=inbound.flow,
                                key=key,
                            )
                            key_seconds += time.monotonic() - began
                            if not updated:
                                logger.error(
                                    f"Failed to update account {account.id} in inbound {inbound.key}; will retry"
                                )
                            elif account.enable:
                                continue
                            # success is no proof that an expired account is off

                        if not account.enable and enable:
                            logger.info(
                                f"Queue account {account.id} to disable in inbound {inbound.key}"
                            )
                            emails_to_disable.append(client_email)
                        elif account.enable and not enable:
                            logger.info(
                                f"Queue account {account.id} to enable in inbound {inbound.key}"
                            )
                            emails_to_enable.append(client_email)

                    # the new keys may have taken a while
                    if not still_on(db, inbound):
                        logger.warning(
                            f"Inbound {inbound.id} is off or edited meanwhile: cleanup stopped"
                        )
                        continue
                    if emails_to_disable:
                        if not xui.api.bulk_disable_clients(emails_to_disable):
                            logger.error(
                                f"Error bulk-disabling {len(emails_to_disable)} client(s) in inbound {inbound.key}"
                            )

                    if emails_to_enable:
                        if not xui.api.bulk_enable_clients(emails_to_enable):
                            logger.error(
                                f"Error bulk-enabling {len(emails_to_enable)} client(s) in inbound {inbound.key}"
                            )

                    if emails_to_delete:
                        if not xui.api.bulk_delete_clients(
                            emails_to_delete, keep_traffic=False
                        ):
                            logger.error(
                                f"Error bulk-deleting {len(emails_to_delete)} client(s) in inbound {inbound.key}"
                            )
                        else:
                            logger.info(
                                f"Successfully deleted {len(emails_to_delete)} client(s) in inbound {inbound.key}"
                            )

                    if inbound.settings is not saved:
                        deleted = set(emails_to_delete)
                        apply_flow(
                            db,
                            xui,
                            inbound,
                            [c for c in clients if c["email"] not in deleted],
                        )

                except Exception as error:
                    db.rollback()
                    logger.error(
                        f"Could not clean up inbound {inbound.id}: {type(error).__name__}"
                    )
        finally:
            _close_xui_cache(xui_cache)
    end = datetime.utcnow().timestamp()
    logger.info(f"End Cleanup Inbounds in {end - start} Sec")


def sync_new_accounts() -> None:
    with GetDB() as db:
        logger.info("Start syncing new accounts in all inbounds")
        start = datetime.utcnow().timestamp()

        xui_cache: Dict[int, Optional[XUI]] = {}
        # by host: None once x-ui answered, else the error text
        contacts: Dict[int, Optional[str]] = {}
        remote_lists: Dict[int, Optional[List[dict]]] = {}
        remote_options: Dict[int, Optional[List[dict]]] = {}
        try:
            active_accounts = get_accounts(
                db=db, return_with_count=False, filter_enable=True, enable=True
            )
            inbounds, count = get_inbounds(db=db, enable=1)
            # a rollback would expire them: a deleted or edited row in mid-run
            db.expunge_all()
            db.commit()  # no transaction stays open while x-ui is asked
            for inbound in one_at_a_time(_to_ask(inbounds, xui_cache)):
                host_name = inbound.host.name if inbound.host else str(inbound.host_id)
                try:
                    logger.info(f"Host {host_name} Inbound Remark: {inbound.remark}")

                    host_id = inbound.host_id
                    xui = _get_xui_for_host(
                        db, host_id, xui_cache, inbound.host, contacts
                    )
                    if xui is None:
                        continue

                    contacts.setdefault(host_id, NO_ANSWER)
                    remote_inbound = xui.api.get_inbound(inbound.key)

                    if remote_inbound is None:
                        logger.warning(
                            f"No reply for Inbound Remark: {inbound.remark} with key {inbound.key} in {host_name}"
                        )
                        if _drop_if_dead(host_id, xui_cache):
                            continue
                        if host_id not in remote_lists:
                            remote_lists[host_id] = xui.api.list_inbounds()
                        if remote_lists[host_id] is not None:
                            contacts[host_id] = None
                            apply_list(db, [inbound], remote_lists[host_id])
                        continue

                    contacts[host_id] = None
                    if on_node(remote_inbound) and host_id not in remote_options:
                        remote_options[host_id] = xui.api.list_options()
                    option = find_row(remote_options.get(host_id), inbound.key)
                    saved = inbound.settings
                    if not (
                        apply_reply(db, inbound, remote_inbound, option)
                        and still_on(db, inbound)
                    ):
                        logger.warning(
                            f"Inbound {inbound.id} is paused, off or edited meanwhile: nothing added"
                        )
                        continue

                    if not has_accounts(params_of(inbound)):
                        continue

                    clients = elora_clients(xui, xui.api.clients_in(remote_inbound))
                    # else the same object: this reply could not be read
                    if inbound.settings is not saved:
                        _save_addresses(db, inbound, remote_inbound, clients)
                    if not _knows_keys(inbound, saved, remote_inbound):
                        logger.warning(
                            f"Inbound {inbound.id} could not be read: nothing added"
                        )
                        continue

                    remote_emails = {client["email"] for client in clients}
                    entries_to_add = []
                    flow_value = inbound.flow if inbound.flow else ""
                    params = params_of(inbound)
                    without_key = 0

                    for account in active_accounts:
                        if not account.enable:
                            logger.debug("Account is disable, skipped to add!")
                            continue

                        if account.host_zone_id != inbound.host.host_zone_id:
                            continue

                        account_unique_email = xui.api.get_account_email_prefix(
                            inbound.key, account.email
                        )

                        if account_unique_email not in remote_emails:
                            key = client_key(params, account.uuid, account_unique_email)
                            if key is None:
                                without_key += 1
                                continue
                            logger.info(
                                f"Queue account {account.id} to add in inbound {inbound.key}"
                            )
                            entries_to_add.append(
                                xui.api.build_client_entry(
                                    email=account_unique_email,
                                    uuid=account.uuid,
                                    inbound_id=inbound.key,
                                    flow=flow_value,
                                    ip_limit=account.ip_limit,
                                    key=key,
                                )
                            )

                    if without_key:
                        logger.warning(
                            f"Inbound {inbound.id} has no key for {without_key} account(s): not added"
                        )
                    if entries_to_add:
                        if not xui.api.bulk_add_clients(entries_to_add):
                            logger.error(
                                f"Error bulk-adding {len(entries_to_add)} client(s) in inbound {inbound.key} on {host_name}"
                            )
                except Exception as error:
                    db.rollback()
                    logger.error(
                        f"Could not sync new accounts in host {host_name} inbound {inbound.remark}[{inbound.key}]: {type(error).__name__}"
                    )
                    continue
            for host_id, error_text in contacts.items():
                record_contact(db, host_id, error_text)
        finally:
            _close_xui_cache(xui_cache)
        end = datetime.utcnow().timestamp()
        logger.info(f"End Sync new accounts in all Inbounds in {end - start} Sec")


def sync_accounts_traffic() -> None:
    with GetDB() as db:
        start = datetime.utcnow().timestamp()

        logger.info(
            "Start syncing accounts traffic from all inbounds " + str(datetime.now())
        )

        xui_cache: Dict[int, Optional[XUI]] = {}
        try:
            inbounds, count = get_inbounds(db=db, enable=1)
            # a rollback would expire them: a deleted or edited row in mid-run
            db.expunge_all()
            db.commit()  # no transaction stays open while x-ui is asked
            # the sync job keeps the settings of the others fresh
            inbounds = [i for i in inbounds if has_accounts(params_of(i))]
            for inbound in one_at_a_time(_to_ask(inbounds, xui_cache)):
                host_name = inbound.host.name if inbound.host else str(inbound.host_id)
                try:
                    logger.info(
                        f"Calculate client state in inbound {inbound.remark} with key {inbound.key} on {host_name}"
                    )

                    xui = _get_xui_for_host(
                        db, inbound.host_id, xui_cache, inbound.host
                    )
                    if xui is None:
                        continue

                    remote_inbound_client_stats = xui.api.get_inbound_client_stats(
                        inbound.key
                    )

                    if remote_inbound_client_stats is None:
                        _drop_if_dead(inbound.host_id, xui_cache)
                    elif remote_inbound_client_stats and still_on(db, inbound):
                        count_traffic(db, xui, inbound, remote_inbound_client_stats)
                except Exception as error:
                    db.rollback()
                    logger.error(
                        f"Could not sync traffics in host {host_name} and inbound {inbound.remark} with key {inbound.key}: {type(error).__name__}"
                    )
                    continue
        finally:
            _close_xui_cache(xui_cache)

        # for db_account in get_accounts(db=db, return_with_count=False):
        #     try:
        #         logger.debug(f"Account uuid: {db_account.uuid}")
        #         logger.debug(f"Account email: {db_account.email}")
        #         logger.debug(f"Account Expire time: {db_account.expired_at}")
        #         logger.debug(f"Account Status: {db_account.enable}")
        #
        #         if not db_account.enable:
        #             logger.debug("Account is disable, skipped to update traffic!")
        #             continue
        #
        #         account_sum_used_traffic = get_account_used_traffic(
        #             db=db, db_account=db_account, delta=0
        #         )
        #
        #         if account_sum_used_traffic:
        #             used_traffic = (
        #                 account_sum_used_traffic.upload
        #                 + account_sum_used_traffic.download
        #             )
        #
        #             update_account_used_traffic(
        #                 db=db, db_account=db_account, used_traffic=used_traffic
        #             )
        #     except Exception as error:
        #         logger.error(error)
        #         logger.error(f"Could not sync traffics for account {db_account.email} ")
        #         continue

        end = datetime.utcnow().timestamp()
        logger.info(
            f"End syncing accounts traffic from all inbounds in {int(end - start)} Sec"
        )


def _expired_message(db, account: Account, due: str) -> str:
    # a paid reserve starts at the next order run, so do not ask for a purchase
    template = (
        USER_NOTIFICATION_ACCOUNT_EXPIRED_RESERVE
        if get_reserved_order(db, account.id)
        else messages.USER_NOTIFICATION_ACCOUNT_EXPIRED
    )
    return template.format(
        id=account.email,
        service_title=html.escape(account.service_title or captions.NO_NAME),
        due=due,
    )


def _expired_keyboard(db, account: Account):
    # a reserve starts by itself: no renew button then
    return None if get_reserved_order(db, account.id) else renew_keyboard(account)


def _end_notice(db, account: Account, renewal: Optional[auto_renew.Check], due: str):
    if renewal is not None:
        return ended(account, renewal, due)
    return _expired_message(db, account, due), _expired_keyboard(db, account)


def _mark_ban(db, account: Account, banned: bool, still) -> bool:
    """Set the ban mark only if the row is `still` as it was read: a refund may
    have turned the service off for good since."""
    return bool(
        db.query(Account)
        .filter(Account.id == account.id, still.is_(True))
        .update({Account.disabled_by_ban: banned})
    )


def _apply_or_lift_ban(db, account: Account, banned_users: Dict[int, User]) -> bool:
    """Turn a banned customer's service off (marked), or back on once the ban is lifted.

    Returns True when the service is banned and the expiry checks must not run.
    Turning it back on is not committed here: the caller saves it.
    """
    user = account.user
    if user is not None and user.banned:
        if account.enable and _mark_ban(db, account, True, Account.enable):
            logger.info(f"Account {account.id} is disabled: its customer is banned")
            record(
                db,
                "account.disabled",
                user_id=account.user_id,
                account_id=account.id,
                summary=f"Account {account.email} disabled",
                details={"reason": "customer banned"},
            )
            update_account_status(db=db, db_account=account, enable=False)
            banned_users[user.id] = user
        return True

    if account.disabled_by_ban and _mark_ban(
        db, account, False, Account.disabled_by_ban
    ):
        logger.info(f"Account {account.id} is enabled: the ban is lifted")
        record(
            db,
            "account.enabled",
            user_id=account.user_id,
            account_id=account.id,
            summary=f"Account {account.email} enabled",
            details={"reason": "ban lifted"},
        )
        account.enable = True
        account.modified_at = datetime.utcnow()
    return False


def _review_account(db, account: Account, now: float, banned_users: Dict[int, User]):
    marked = account.disabled_by_ban
    if _apply_or_lift_ban(db, account, banned_users):
        return

    account_expire_time = 0
    if account.expired_at:
        account_expire_time = account.expired_at.timestamp()

    time_over = 0 < account_expire_time <= now
    data_over = (account.used_traffic or 0) >= (account.data_limit or 0) > 0

    renewal = None
    # one that ended during a ban is saved as on and off at once, and never charged
    if (time_over or data_over) and account.enable and not marked:
        # before the service is turned off: a stop in between leaves a paid order
        renewal = auto_renew.charge(db, account)
        if renewal is None and not (account.enable and auto_renew.has_ended(account)):
            # extended, refunded or turned off since the job read it
            db.rollback()
            return

    if time_over and account.enable:
        logger.info("Account has been expired due to expired time.")
        logger.info(f"Account id: {account.id}")
        logger.info(f"Account email: {account.email}")
        logger.info(f"Account Expire time: {account.expired_at}")
        logger.info(f"Account status: {account.enable}")
        record(
            db,
            "account.expired",
            user_id=account.user_id,
            account_id=account.id,
            summary=f"Account {account.email} ended, its time is over",
            details={"reason": "time"},
        )
        update_account_status(db=db, db_account=account, enable=False)

        message, keyboard = _end_notice(db, account, renewal, captions.EXPIRE_TIME)
        _send_notification(
            db=db,
            db_user=account.user,
            message=message,
            type_=NotificationType.account,
            keyboard=keyboard,
        )

    elif data_over and account.enable:
        logger.info("Account has been expired due to exceeded Data limit usage.")
        logger.info(f"Account id: {account.id}")
        logger.info(f"Account email: {account.email}")
        logger.info(f"Account Expire time: {account.expired_at}")
        logger.info(f"Account status: {account.enable}")

        record(
            db,
            "account.expired",
            user_id=account.user_id,
            account_id=account.id,
            summary=f"Account {account.email} ended, its traffic is used up",
            details={"reason": "traffic"},
        )
        update_account_status(db=db, db_account=account, enable=False)

        message, keyboard = _end_notice(
            db, account, renewal, captions.EXCEEDED_DATA_LIMIT
        )
        _send_notification(
            db=db,
            db_user=account.user,
            message=message,
            type_=NotificationType.account,
            keyboard=keyboard,
        )

    elif marked:
        db.commit()  # the ban is lifted


def review_accounts():
    now = datetime.utcnow().timestamp()
    logger.info("Start Review Accounts")

    with GetDB() as db:
        banned_users: Dict[int, User] = {}  # one note per customer, not per service
        # ids only: the rows are loaded one by one, so a deleted row cannot
        # break the error log (its id is already known)
        account_ids = [
            row.id
            for row in sorted(
                get_accounts(db=db, return_with_count=False),
                # the one that ended first is renewed first from a shared balance
                key=lambda row: (row.expired_at or datetime.max, row.id),
            )
        ]
        for account_id in account_ids:
            try:
                account = (
                    db.query(Account)
                    .populate_existing()
                    .filter(Account.id == account_id)
                    .first()
                )
                if account is None:  # removed since the list was read
                    continue
                _review_account(db, account, now, banned_users)
            except Exception as error:
                # one service must not stop the others
                db.rollback()
                logger.error(
                    f"Review failed for account {account_id}: {type(error).__name__}"
                )

        for user_id, user in banned_users.items():
            try:
                _send_notification(
                    db=db,
                    db_user=user,
                    message=messages.banned_note(),
                    type_=NotificationType.account,
                )
            except Exception as error:
                db.rollback()
                logger.error(
                    f"Ban note failed for user {user_id}: {type(error).__name__}"
                )
    logger.info("End Review Accounts")


def sync_accounts_status():
    now = datetime.utcnow().timestamp()
    logger.info("Start Sync accounts status " + str(datetime.now()))

    with GetDB() as db:
        for account in get_accounts(db=db, return_with_count=False):
            second_ago_updated = 0
            if account.modified_at:
                second_ago_updated = now - account.modified_at.timestamp()

            if second_ago_updated < config.REVIEW_ACCOUNTS_INTERVAL * 2:
                logger.info(f"Account id: {account.id}")
                logger.info(f"Account email: {account.email}")
                logger.info(f"Account expire time: {account.expired_at}")
                logger.info(f"Account status: {account.enable}")
                logger.info((f"Account modified at: {account.modified_at}"))
                if account.enable:
                    update_client_in_all_inbounds(
                        db=db, db_account=account, enable=True
                    )
                    logger.info(
                        f"Account with email {account.email} enable successfully"
                    )

                else:
                    update_client_in_all_inbounds(
                        db=db, db_account=account, enable=False
                    )
                    logger.info(
                        f"Account with email {account.email} disable successfully"
                    )
            else:
                logger.debug(f"Skip Account with email {account.email}")


REMOVAL_WARNING_MARKER = "removal_warning"


def _removal_warning(db, db_account: Account) -> Optional[Notification]:
    """The warning for this disabled period: a renewed account ends again with a new one."""
    query = db.query(Notification).filter(
        Notification.account_id == db_account.id,
        Notification.details == REMOVAL_WARNING_MARKER,
    )
    if db_account.modified_at:
        query = query.filter(Notification.created_at > db_account.modified_at)
    return query.order_by(Notification.created_at).first()


def _warn_before_removal(db, db_account: Account) -> None:
    create_notification(
        db=db,
        db_user=db_account.user,
        db_account=db_account,
        notification=NotificationCreate(
            user_id=db_account.user_id,
            approve=True,
            level=0,
            message=REMOVAL_WARNING_NOTIFICATION.format(
                service_title=html.escape(db_account.service_title or captions.NO_NAME),
                account_email=db_account.email,
            ),
            type=NotificationType.account,
            details=REMOVAL_WARNING_MARKER,
            keyboard=renew_keyboard(db_account),
        ),
    )


def _is_banned(db, user_id: Optional[int]) -> bool:
    # a column read: the User row held in this long session may be old
    if user_id is None:
        return False
    return bool(db.query(User.banned).filter(User.id == user_id).scalar())


def _held_by_ban(db, account_id: int, user_id: Optional[int]) -> bool:
    """Banned, or lifted but not yet turned back on by the review job."""
    marked = db.query(Account.disabled_by_ban).filter(Account.id == account_id).scalar()
    return bool(marked) or _is_banned(db, user_id)


def remove_disabled_accounts(last_days: int, now: Optional[datetime] = None):
    # modified_at and created_at are written with utcnow
    now = now or datetime.utcnow()
    last_day_later = now - timedelta(days=last_days)

    logger.info(
        f"Remove accounts that disabled before last {last_days} days/ {last_day_later}"
    )

    with GetDB() as db:
        # ids only: the rows are re-read one by one, as the list gets old during the run
        account_ids = [
            row.id
            for row in get_accounts(
                db=db, return_with_count=False, filter_enable=True, enable=False
            )
        ]
        for account_id in account_ids:
            try:
                db_account = (
                    db.query(Account)
                    .populate_existing()
                    .filter(Account.id == account_id)
                    .first()
                )
                # deleted or enabled again since the list was read
                if db_account is None or db_account.enable:
                    continue

                # disabled by a ban is not removed
                if _held_by_ban(db, account_id, db_account.user_id):
                    continue

                # waits disabled for its reserve; removal would cost the customer the link
                if get_reserved_order(db, account_id):
                    continue

                if db_account.is_test:
                    pass  # no warning for tests: today's rule
                elif db_account.modified_at and db_account.modified_at < last_day_later:
                    warning = _removal_warning(db, db_account)
                    if warning is None:
                        _warn_before_removal(db, db_account)
                        continue
                    # a failed warning counts too, so a blocked bot does not keep accounts
                    if (
                        warning.status == NotificationStatus.pending
                        or warning.created_at > now - timedelta(days=1)
                    ):
                        continue
                else:
                    continue
            except Exception as error:
                db.rollback()
                logger.error(
                    f"Removal check failed for account {account_id}: {type(error).__name__}"
                )
                continue

            logger.info(f"Try to delete disabled account {account_id}")
            delete_account(db=db, db_account=db_account)


def delete_account(db, db_account: Account):
    account_id = db_account.id
    try:
        # delete_client_in_all_inbounds(db=db, db_account=db_account)

        remove_account(db=db, db_account=db_account)

    except Exception as error:
        # a half-done write would break every later removal; no text, it may hold links
        db.rollback()
        logger.error(f"Error in delete account {account_id}: {type(error).__name__}")


def remove_unused_test_accounts(last_days: int):
    today = datetime.utcnow()
    last_day_later = today - timedelta(days=last_days)

    logger.info(
        f"Remove Test accounts that Not used and created before last {last_days} days/ {last_day_later}"
    )

    with GetDB() as db:
        for db_account in get_accounts(
            db=db, return_with_count=False, filter_enable=True, test_account=True
        ):
            if (
                db_account.modified_at
                and db_account.modified_at < last_day_later
                and db_account.used_traffic == 0
                and db_account.email.startswith(config.TEST_ACCOUNT_EMAIL_PREFIX)
                and not _held_by_ban(db, db_account.id, db_account.user_id)
            ):
                logger.info(f"Try to delete Test account {db_account.id}")
                delete_account(db=db, db_account=db_account)


def _send_notification(
    db,
    db_user: User,
    message: str,
    type_: NotificationType,
    level: int = 0,
    keyboard=None,
):
    create_notification(
        db=db,
        db_user=db_user,
        notification=NotificationCreate(
            user_id=db_user.id,
            approve=True,
            message=message,
            level=level,
            type=type_,
            keyboard=keyboard,
        ),
    )


@as_job("account review")
def run_review_account_jobs():
    logger.info(f"Start Review Account Jobs")
    review_accounts()
    clean_up_inbounds()
    # sync_accounts_status()
    logger.info(f"End Review Account Jobs")


@as_job("turning accounts off")
def turn_off_accounts():
    turn_off_waiting()


@as_job("account removal")
def run_remove_disabled_accounts_jobs():
    remove_disabled_accounts(config.REMOVE_DISABLED_ACCOUNTS_LAST_DAYS)
    remove_unused_test_accounts(config.REMOVE_UNUSED_TEST_ACCOUNTS_LAST_DAYS)


if config.ENABLE_SYNC_ACCOUNTS:
    scheduler.add_job(
        func=run_review_account_jobs,
        max_instances=1,
        trigger="interval",
        seconds=config.REVIEW_ACCOUNTS_INTERVAL,
    )

    scheduler.add_job(
        func=sync_new_accounts,
        max_instances=1,
        trigger="interval",
        seconds=config.SYNC_ACCOUNTS_INTERVAL,
    )

    scheduler.add_job(
        func=sync_accounts_traffic,
        max_instances=1,
        trigger="interval",
        seconds=config.SYNC_ACCOUNTS_TRAFFIC_INTERVAL,
    )

    scheduler.add_job(
        func=turn_off_accounts,
        max_instances=1,
        trigger="interval",
        seconds=config.REVIEW_ACCOUNTS_INTERVAL,
    )
else:
    logger.warning("Sync accounts JOBS are disabled!")

if config.ENABLE_REMOVE_DISABLED_ACCOUNTS:
    scheduler.add_job(
        func=run_remove_disabled_accounts_jobs,
        max_instances=1,
        trigger="interval",
        seconds=config.REMOVE_DISABLED_ACCOUNTS_JOB_INTERVAL,
    )
else:
    logger.warning("Remove disabled account JOBS are disabled!")
