# Automatic Renewal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A customer agrees once per service, and the bot buys the same package from their balance when the service ends.

**Architecture:** One new module, `src/commerce/auto_renew.py`, holds every rule and decision. The account review job asks it to buy just before it turns an ended service off; the existing order job delivers. `src/notification/auto_renew.py` turns a decision into a message with buttons. The bot, the reminders, the top-up message and the panel only call these two.

**Tech Stack:** FastAPI 0.125, Pydantic v1, SQLAlchemy 2.0, Alembic, pyTelegramBotAPI; React 18, Formik.

**Spec:** `docs/superpowers/specs/2026-12-30-automatic-renewal-design.md`

## Global Constraints

- Python 3.13, no `match`, no `X | Y` unions at runtime; Pydantic v1.
- Never edit a committed Alembic revision. One head (now `e5c1a8d4f7b3`; run `alembic heads` again before making the revision).
- Never creates debt, never uses a discount code, never charges more than the accepted price.
- With the switch off, every message, button and keyboard is exactly as today.
- Button data can be forged: always check that the account belongs to the caller. Button data is at most 64 bytes.
- Never write `modified_at` for these settings: the removal warning uses it.
- Tests use in-memory SQLite with only the needed tables. Where `enabled()` is now reached, add `ConfigSetting.__table__` to that test engine; never catch the missing table in product code.
- Bot texts are Persian, in `src/messages.py`. Panel texts use `t('English')` with Persian in `panel/src/ui/fa.json`; activity names in `fa-server.json`.
- This repository is public: no real prices, customers or server details, also not in tests and help.
- Never run bots or jobs on copied live data. Use `ELORA_CHECK_MODE=1`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

- The customer tops up while the review job is running: the job must see the new balance, not the one it loaded at the start. (Task 2)
- The server stops after the package is bought and before the service is turned off: one order, one charge, and the service still renews. (Task 2)
- A renewed service ends again within a day, for example because old traffic was counted twice: no second charge. (Task 2)
- Two services end together and the balance covers one: one renews, the other asks, the balance never goes below zero. (Task 2)
- An operator opens an old panel page and saves the account after the customer turned renewal on or off: the customer's choice stays. (Task 5)

---

### Task 1: Columns and rules

**Files:**
- Create: `src/commerce/auto_renew.py`, one revision `add_auto_renew_to_account` in `src/migration/alembic/versions/`
- Modify: `src/accounts/models.py`, `src/commerce/service.py` (`complete_order`), `src/activity/actions.py`, `panel/src/ui/fa-server.json`
- Test: `tests/test_auto_renew.py`

**Interfaces:**
- Consumes: `create_order`, `get_reserved_order`, `get_service` from `src.commerce.service`; `record` from `src.activity.service`; `get_setting(db, key, cast)` from `src.config_setting.service`.
- Produces, in `src/commerce/auto_renew.py`:

```python
SETTING = "AUTO_RENEW_ENABLED"          # 1 = on; anything else, or missing = off
REPEAT_LIMIT = timedelta(hours=24)

class State(str, Enum):
    ready = "ready"          # it can be bought now
    renewed = "renewed"      # charge() bought it
    low = "low"
    price_up = "price_up"
    not_sold = "not_sold"
    too_soon = "too_soon"

class Check(NamedTuple):
    state: State
    service: Optional[Service]
    price: int               # what it costs now
    accepted: int
    missing: int             # 0 unless low

def enabled(db: Session) -> bool: ...
def price_of(service: Service) -> int: ...
def last_package(db: Session, account_id: int) -> Optional[Service]: ...
def can_offer(db: Session, account: Account) -> bool: ...
def turn_on(db: Session, account: Account, service_id: int, price: int) -> bool: ...
def turn_off(db: Session, account: Account, reason: str) -> bool: ...
def check(db: Session, account: Account) -> Optional[Check]: ...
def package_changed(db: Session, account_id: int, service_id: Optional[int]) -> None: ...
```

- [ ] **Step 1: Write the failing tests** in `tests/test_auto_renew.py`, on `DiscountTestCase`.

The class `AutoRenewCase` is reused by later tasks. Its `setUp` makes a customer with balance 1000, a service `Gold` (price 500, discount 100, duration 30, on sale), an account that is on, a completed order for it with `delivery_started_at` 30 days ago, and stores `AUTO_RENEW_ENABLED` = 1. Helper: `on(account, price=400)` sets the two columns.

```python
def test_the_switch_is_off_unless_it_is_one(self):
    for value, expected in ((None, False), (0, False), ("0", False), ("False", False), (1, True), ("1", True)):
        set_setting(self.db, auto_renew.SETTING, value)
        self.assertEqual(auto_renew.enabled(self.db), expected, value)

def test_the_offer_needs_a_live_paid_service_on_sale(self):
    self.assertTrue(auto_renew.can_offer(self.db, self.account))
    # each alone makes it False: switch off; account.enable False; test email prefix;
    # Gold not on sale; Gold is config.TEST_SERVICE_ID; no order with a package

def test_turning_on_stores_the_package_and_the_price_shown(self):
    self.assertTrue(auto_renew.turn_on(self.db, self.account, self.gold.id, 400))
    self.assertEqual((self.account.auto_renew_service_id, self.account.auto_renew_price), (self.gold.id, 400))

def test_turning_on_is_refused_when_the_page_is_old(self):
    self.assertFalse(auto_renew.turn_on(self.db, self.account, self.gold.id, 399))
    self.assertFalse(auto_renew.turn_on(self.db, self.account, self.silver.id, 400))
    self.assertIsNone(self.account.auto_renew_service_id)

def test_turning_on_or_off_leaves_modified_at(self): ...   # equal before and after both

def test_check_names_the_state(self):
    self.on(self.account)
    # balance 1000 -> ready, price 400;  balance 150 -> low, missing 250
    # price 600 -> price_up, price 500, accepted 400;  Gold not on sale -> not_sold
    # discount 200 -> ready, price 300

def test_check_is_none_when_it_does_not_apply(self):
    # each alone: not turned on, switch off, a paid reserve, a banned customer, a test account

def test_another_package_turns_it_off_and_the_same_or_none_does_not(self):
    # complete_order for Gold, then for an order without service_id: still on
    # complete_order for Silver: both columns None, "account.auto_renew_off" with reason "package changed"
```

- [ ] **Step 2:** Run `python -m unittest tests.test_auto_renew -v`. Expected: FAIL, no module `auto_renew`.

- [ ] **Step 3: Add the columns** to `Account`: `auto_renew_service_id = Column(Integer, ForeignKey("service.id", ondelete="SET NULL"), nullable=True)` and `auto_renew_price = Column(Integer, nullable=True)`, with the comment "set = automatic renewal is on, for this package at no more than this price". The revision adds both, names the constraint `fk_account_auto_renew_service_id_service`, and its downgrade drops only these.

- [ ] **Step 4: Implement the module.** What the tests do not decide:
  - `enabled`: `get_setting(db, SETTING, int) == 1`. Never cast with `bool`: `bool("False")` is `True`.
  - `price_of`: `max(0, (price or 0) - (discount or 0))`, the same as `purchase._look`.
  - `last_package`: the package of the newest `paid` or `completed` order of the account that has a `service_id`.
  - `check` first runs `db.refresh(account.user)` and reads the service with `populate_existing()`: the review job keeps one session with `expire_on_commit=False`, so what it holds may be minutes old.
  - `turn_on` and `turn_off` commit. `turn_off` returns False and records nothing when it was off already. `turn_on` checks `can_offer`, `last_package(...).id == service_id` and `price_of(...) == price`.
  - `package_changed` does not commit. `complete_order` calls it before its own `db.commit()`, on the object from `db.get(Account, account_id)`, so that `_completion_notice` sees the change. Import it inside the function: `auto_renew` imports `commerce.service`.

- [ ] **Step 5: Add the activity names.** `"account.auto_renew_on": "Automatic renewal turned on"`, `"account.auto_renew_off": "Automatic renewal turned off"`, and their Persian: «تمدید خودکار روشن شد», «تمدید خودکار خاموش شد». `turn_off` puts `{"reason": reason}` in the details.

- [ ] **Step 6:** Run `python -m unittest tests.test_auto_renew tests.test_activity_complete tests.test_migration_heads -v`, then `alembic upgrade head`, `alembic downgrade -1` and `alembic upgrade head` on the development database. Expected: PASS, no error.

- [ ] **Step 7: Commit** "Automatic renewal: columns and rules".

### Task 2: Renew when the service ends

**Files:**
- Modify: `src/commerce/auto_renew.py`, `src/jobs/account_jobs.py` (`_review_account`), `src/messages.py`, `src/activity/actions.py`, `panel/src/ui/fa-server.json`, `tests/test_activity_complete.py` (`JOBS`)
- Create: `src/notification/auto_renew.py`
- Test: `tests/test_auto_renew_jobs.py`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `auto_renew.charge(db: Session, account: Account) -> Optional[Check]`: buys if it can. None means "nothing to do with automatic renewal: send today's message". Never raises.
  - `src/notification/auto_renew.py`: `ended(account: Account, result: Check, due: str) -> Tuple[str, Optional[str]]`: the text, and the keyboard **as JSON text**, which `account_jobs._send_notification` takes. (The one in `commerce/service.py` takes a list.)

- [ ] **Step 1: Write the failing tests** on `AutoRenewCase`, with the `GetDB` patching of `tests/test_phase1_jobs_reserve_notices.py`. `end(account)` sets `expired_at` two days ago (the job compares it with a UTC clock, so "one hour ago" fails on computers ahead of UTC); `review()` runs `account_jobs.review_accounts()`.

```python
def test_time_and_data_both_renew(self):
    # once with expired_at in the past, once with used_traffic == data_limit
    self.review()
    order = get_reserved_order(self.db, self.account.id)
    self.assertEqual((order.service_id, order_price(order)), (self.gold.id, 400))
    self.assertEqual(self.balance(), 600)
    self.assertFalse(self.account.enable)                   # the order job starts it
    self.assertIn("به‌طور خودکار", self.last_text())
    self.assertIn("account.auto_renewed", self.actions())

def test_a_lower_price_is_charged_as_it_is(self): ...       # discount 200: balance 700

def test_low_balance_asks_and_stays_on(self):
    # balance 150: no order, balance 150, off, text has "250", keyboard has "tu:start:<gold>:<account>"
    # auto_renew_service_id still set; "account.auto_renew_failed" with reason "low"

def test_a_higher_price_or_a_package_not_sold_asks_and_turns_it_off(self):
    # price 600: text has "400" and "500", keyboard has "buy_service_step_1:<gold>:<account>"
    # not on sale: keyboard has "recharge_service_1:<account>";  both: columns None, no order

def test_a_reserve_is_used_first(self): ...                 # balance unchanged, today's reserve message
def test_a_banned_customer_is_never_charged(self): ...
def test_off_by_an_operator_is_never_charged(self): ...     # enable False and expired: no order
def test_switch_off_gives_exactly_todays_message(self): ... # text and keyboard equal to an account without it

def test_a_topup_during_the_run_counts(self):
    # load the user with balance 0 in the job's session, set 1000 in a second session on the same engine: renewed

def test_a_stop_after_buying_charges_once(self):
    with patch.object(account_jobs, "update_account_status", side_effect=RuntimeError):
        self.review()
    self.review()
    self.assertEqual((self.paid_orders(), self.balance(), self.account.enable), (1, 600, False))

def test_no_second_charge_within_a_day(self):
    # last completed order has delivery_started_at one hour ago: no order, still on, reason "too_soon"

def test_two_services_and_money_for_one(self):
    # balance 500, both end: one paid order, balance 100, the other gets the low balance text

def test_an_error_never_keeps_an_ended_service_on(self):
    with patch.object(auto_renew, "create_order", side_effect=RuntimeError("x")):
        self.review()
    self.assertFalse(self.account.enable)
    self.assertEqual(self.balance(), 1000)                  # and today's message with the renew button
```

- [ ] **Step 2:** Run `python -m unittest tests.test_auto_renew_jobs -v`. Expected: FAIL, no `charge`.

- [ ] **Step 3: Implement `charge`**, in this order:
  1. `check(db, account)`; None stays None.
  2. `ready`, but the newest completed order has `delivery_started_at` within `REPEAT_LIMIT` (UTC): `too_soon`.
  3. `ready`: `record(db, "account.auto_renewed", ...)`, then `create_order(db, account.user, OrderCreate(user_id=..., status=OrderStatus.paid), db_account=account, db_service=service, max_payable=account.auto_renew_price)`. The record is saved or rolled back with the order. Return `renewed`.
  4. `ReserveAlreadyExistsError`: return None. `NoEnoughBalanceError` or `PriceChangedError`: run `check` again and use that state. If it now says `ready`, or on any other error: `db.rollback()`, record reason `error`, log only the error's class name, return None.
  5. For `price_up` and `not_sold`: `turn_off` with that reason. For every state except `renewed`: record `account.auto_renew_failed` with `{"reason": state}` and commit.

- [ ] **Step 4: Use it in `_review_account`.** In both end branches, `renewal = auto_renew.charge(db, account)` is the **first** line, before `record("account.expired")`: `create_order` rolls back on failure, and an order made first survives a stop. When `renewal` is not None the text and keyboard come from `ended(...)`, otherwise from `_expired_message` and `_expired_keyboard` as today.

- [ ] **Step 5: Add the texts** to `src/messages.py`. Names and prices go through `html.escape` and `f"{n:,}"`.

```python
AUTO_RENEW_ENDED = "⏳ سرویس {service_title} شما با شناسه {id} به دلیل {due} به پایان رسید.\n\n"
AUTO_RENEW_DONE = "🔁 بسته {plan} به‌طور خودکار از موجودی شما خریده شد. سرویس شما تا چند دقیقه دیگر با همان لینک دوباره فعال می‌شود."
AUTO_RENEW_LOW = "🔁 تمدید خودکار انجام نشد، چون موجودی شما برای بسته {plan} کافی نیست.\n\n💰 مبلغ موردنیاز برای افزایش موجودی: <b>{missing} تومان</b>\n\nبعد از افزایش موجودی، دکمه تمدید برای شما فرستاده می‌شود.\n\n⚠️ سرویس‌های خاموش پس از مدتی برای همیشه حذف می‌شوند، پس لطفاً زودتر اقدام کنید."
AUTO_RENEW_PRICE_UP = "🔁 تمدید خودکار انجام نشد و خاموش شد، چون قیمت بسته {plan} از {accepted} به <b>{price} تومان</b> تغییر کرده است.\n\nاگر با قیمت جدید موافقید، سرویس را با دکمه زیر تمدید کنید."
AUTO_RENEW_NOT_SOLD = "🔁 تمدید خودکار انجام نشد و خاموش شد، چون بسته {plan} دیگر فروخته نمی‌شود.\n\nلطفاً با دکمه زیر بسته دیگری انتخاب کنید."
AUTO_RENEW_TOO_SOON = "🔁 این بسته کمتر از یک روز پیش شروع شده بود، بنابراین بدون تأیید شما دوباره خریده نشد.\n\nاگر می‌خواهید سرویس ادامه پیدا کند، آن را با دکمه زیر تمدید کنید."
```

  Buttons: `low` has `discount_messages.BTN_TOPUP` with `resume.START_PREFIX + f"{service.id}:{account.id}"`; `price_up` has `RENEW_SERVICE_BUTTON` with `buy_service_step_1:{service.id}:{account.id}`; `not_sold` and `too_soon` use `renew_keyboard(account)`; `renewed` has none.

- [ ] **Step 6: Add the activity names** `"account.auto_renewed": "Account renewed automatically"` («اکانت خودکار تمدید شد») and `"account.auto_renew_failed": "Automatic renewal not done"` («تمدید خودکار انجام نشد»). Add these two, `account.auto_renew_off`, `order.created` and `order.paid` to `run_review_account_jobs` in `JOBS`.

- [ ] **Step 7:** Run `python -m unittest tests.test_auto_renew_jobs tests.test_phase1_jobs_reserve_notices tests.test_phase4a_bans tests.test_money_races tests.test_activity_complete -v`. Expected: PASS.

- [ ] **Step 8: Commit** "Automatic renewal: buy the package when the service ends".

### Task 3: Reminders that tell the truth

**Files:**
- Modify: `src/notification/auto_renew.py`, `src/jobs/notification_jobs.py`, `src/auto_message/audience.py` (`_renew_early`), `src/messages.py`
- Test: `tests/test_auto_renew_jobs.py`, `tests/test_auto_message_audience.py`

**Interfaces:**
- Consumes: `auto_renew.check`, `auto_renew.enabled`.
- Produces: `reminder(account: Account, result: Check, lead: str) -> Tuple[str, Optional[str]]` (keyboard as JSON text).

- [ ] **Step 1: Write the failing tests.**

```python
def test_each_reminder_says_it_will_renew(self):
    # three-day, last-day, 80 and 95 percent: text has "400" and "کافی باشد"; button "auto_renew:<account>"
    # each is sent once: running the job twice adds nothing

def test_a_reminder_with_a_low_balance_says_how_much(self): ...   # "250" and the tu:start button
def test_a_reminder_with_a_new_price_or_no_package(self): ...     # price_up: "auto_renew:<account>"; not_sold: recharge_service_1
def test_without_it_the_four_reminders_are_unchanged(self): ...   # also with the switch off

# audience
def test_renew_early_leaves_out_automatic_renewal_only_while_it_works(self):
    self.assertEqual(self.ids(K.renew_early), [])          # turned on, switch 1
    set_setting(self.db, auto_renew.SETTING, 0)
    self.assertEqual(self.ids(K.renew_early), [self.user.id])
```

- [ ] **Step 2:** Run both files. Expected: FAIL, today's texts.

- [ ] **Step 3: Implement.** In both reminder jobs, after the existing `count == 0 and not get_reserved_order(...)` test, call `check`; if it is not None use `reminder(...)` for the text and keyboard. Type and level stay the same, so "sent once" keeps working. In `_renew_early` add `Account.auto_renew_service_id.is_(None)` to the filters only when `enabled(db)`.

```python
AUTO_RENEW_LEAD_DAYS = "⏰ کمتر از {days} روز تا پایان اعتبار سرویس {service_title} شما با شناسه {account_email} باقی مانده است.\n\n"   # days: "یک" for the last day
AUTO_RENEW_LEAD_DATA = "📊 شما بیش از {percent} درصد از حجم سرویس {service_title} با شناسه {account_email} را مصرف کرده‌اید.\n\n"
AUTO_RENEW_WILL = "🔁 تمدید خودکار روشن است. وقتی سرویس تمام شود، بسته {plan} به مبلغ <b>{price} تومان</b> از موجودی شما خریده می‌شود، اگر موجودی شما در آن زمان کافی باشد."
AUTO_RENEW_WILL_LOW = "🔁 تمدید خودکار روشن است، اما موجودی شما برای بسته {plan} کافی نیست. برای اینکه سرویس قطع نشود، <b>{missing} تومان</b> به موجودی خود اضافه کنید."
AUTO_RENEW_WILL_PRICE = "🔁 قیمت بسته {plan} از {accepted} به <b>{price} تومان</b> تغییر کرده است. تا قیمت جدید را تأیید نکنید، تمدید خودکار انجام نمی‌شود."
AUTO_RENEW_WILL_NOT = "🔁 بسته {plan} دیگر فروخته نمی‌شود، بنابراین تمدید خودکار انجام نمی‌شود. لطفاً بسته دیگری انتخاب کنید."
BTN_AUTO_RENEW = "🔁 تمدید خودکار"
```

- [ ] **Step 4:** Run `python -m unittest tests.test_auto_renew_jobs tests.test_auto_message_audience tests.test_phase3_jobs tests.test_phase1_jobs_reserve_notices -v`. Expected: PASS.

- [ ] **Step 5: Commit** "Automatic renewal: reminders say what will happen".

### Task 4: The bot, and the button after a top-up

**Files:**
- Create: `src/telegram/user/auto_renew_handlers.py`
- Modify: `src/telegram/user/keyboard.py` (`my_account`), `src/telegram/user/user_handlers.py` (`account_detail`, `cancel_reserve_ask`), `src/telegram/utils.py`, `src/commerce/service.py` (`_completion_notice`), `src/topup/resume.py`, `src/commerce/auto_renew.py`, `src/activity/bot.py`, `src/messages.py`, `tests/topup_db.py`
- Test: `tests/test_auto_renew_bot.py`, `tests/test_topup_resume.py`

**Interfaces:**
- Consumes: `can_offer`, `last_package`, `price_of`, `turn_on`, `turn_off`, `check`.
- Produces:
  - Buttons: `auto_renew:<account>`, `auto_renew_ok:<account>:<service>:<price>`, `auto_renew_off:<account>`.
  - In `src/telegram/utils.py`, each loading the account, checking its owner and writing **in one session**, like `cancel_own_reserve`:
    - `auto_renew_state(telegram_user, account_id: int) -> Optional[bool]`: True on, False can be offered, None no button.
    - `auto_renew_view(telegram_user, account_id: int) -> Optional[AutoRenewView]`: plain values for the page (`on`, `offer`, `state`, `service_title`, `service_id`, `plan`, `price`, `accepted`, `balance`), None if it is not theirs. `state` is for the stored package, the other package values are for the one bought last.
    - `turn_on_own_auto_renew(telegram_user, account_id: int, service_id: int, price: int) -> bool` and `turn_off_own_auto_renew(telegram_user, account_id: int) -> bool`.
  - `BotUserKeyboard.my_account(account, has_reserved_service=False, auto_renew: Optional[bool] = None)`.
  - `auto_renew.waiting(db: Session, chat_id: int) -> Optional[Tuple[int, int]]`: `(service_id, account_id)` of the service of this customer that ended first, by time or data, and could be renewed now.

- [ ] **Step 1: Write the failing tests**, loading the handlers as `tests/test_discount_bot.load_handlers` does.

```python
def test_the_service_page_shows_the_state(self):
    # can be offered: "🔁 تمدید خودکار: خاموش";  on: "🔁 تمدید خودکار: روشن"
    # switch off, or a test account: no such button

def test_the_page_shows_package_price_and_when_before_yes(self):
    # auto_renew:<account> -> text has "Gold", "400" and "به پایان برسد"; button auto_renew_ok:<account>:<gold>:400; nothing saved

def test_yes_saves_and_an_old_price_asks_again(self):
    # ok with 400 -> on.  Price now 600, ok with 400 -> still off, page shows 500 and a new button

def test_off_works_also_after_the_service_ended(self): ...
def test_when_it_is_on_every_page_can_turn_it_off(self):
    # price up: the question with the new price, and auto_renew_off:<account>
    # not sold: AUTO_RENEW_WILL_NOT and auto_renew_off:<account>, no auto_renew_ok button
    # another package in reserve: the question for that package, and auto_renew_off:<account>

def test_the_choice_is_really_saved(self):
    # utils.GetDB gives a NEW session on the same engine for each call, as in production;
    # after yes, and after off, read the columns in one more new session

def test_another_customers_or_forged_buttons_change_nothing(self):
    for data in (f"auto_renew_ok:{self.other.id}:{self.gold.id}:400", "auto_renew_ok:x:y:z", "auto_renew_ok:1", "auto_renew_off:-1"): ...
def test_every_button_fits_64_bytes(self): ...              # ids and price of 2**31 - 1
def test_the_ready_message_offers_it_only_when_it_is_off(self): ...
def test_canceling_a_reserve_says_it_stays_on(self): ...

# tests/test_topup_resume.py
def test_a_topup_from_the_menu_offers_the_waiting_renewal(self):
    # no remembered plan, ended service, balance covers it: token "tu:buy:<gold>:<account>", RENEW_SERVICE_BUTTON
def test_no_button_when_it_does_not_cover_or_a_reserve_exists(self): ...
def test_no_button_for_a_service_turned_off_or_refunded(self): ...   # off, with time and data left
def test_a_remembered_plan_wins(self): ...
```

- [ ] **Step 2:** Run both files. Expected: FAIL.

- [ ] **Step 3: Implement the handlers.** `auto_renew:` shows the "on" page only if it is on, for `last_package`, at a price not above the accepted one; otherwise the question page. **Whenever it is on, every page has the `auto_renew_off:` button.** If it is on but `can_offer` is False, the page gives the reason (`AUTO_RENEW_WILL_NOT` for a package not sold, else `AUTO_RENEW_UNAVAILABLE`) and only the off and back buttons. If it is off and `can_offer` is False: `AUTO_RENEW_UNAVAILABLE` as an alert. All three handlers have `is_subscribed_user=True`. Pages use `utils.edit_or_send` with a back button to `account_detail:<account>`. Handlers never pass an account from `get_own_account` to `turn_on` or `turn_off`: its session is closed, so nothing would be saved. Every tap is answered. Add the three names to `BUTTONS` in `src/activity/bot.py`: `auto_renew` and `auto_renew_off` with `_ACCOUNT`, `auto_renew_ok` with `("account_id", "service_id", "price")`.

- [ ] **Step 4: Implement the three small places.**
  - `_completion_notice` adds a fourth button `BTN_AUTO_RENEW` when `can_offer` and it is off.
  - `cancel_reserve_ask` adds `AUTO_RENEW_STAYS_ON` to its text when it is on.
  - `resume.buttons`: without a remembered plan, use `auto_renew.waiting(db, chat_id)` (import inside the function: `commerce.service` imports `resume`). `waiting` needs: account off, not `disabled_by_ban`, no reserve, `check(...).state == ready`, and really ended: `expired_at <= datetime.now()` or `used_traffic >= data_limit > 0`; ordered by `expired_at`. Do **not** call `resume.remember` from the job: there is one row per chat, and it would replace another purchase.

```python
AUTO_RENEW_BUTTON = "🔁 تمدید خودکار: {state}"      # روشن / خاموش
AUTO_RENEW_ASK = "🔁 <b>تمدید خودکار</b>\n\nسرویس: {service_title}\nبسته: <b>{plan}</b>\nمبلغ: <b>{price} تومان</b>\n\nوقتی زمان یا حجم سرویس به پایان برسد، همین بسته از موجودی شما خریده می‌شود. تا آن زمان مبلغی کم نمی‌شود.\n\nاگر قیمت بیشتر شود یا موجودی کافی نباشد، چیزی خریده نمی‌شود و از شما می‌پرسیم. هر زمان بخواهید می‌توانید آن را خاموش کنید."
AUTO_RENEW_ON = "🔁 <b>تمدید خودکار روشن است.</b>\n\nسرویس: {service_title}\nبسته: <b>{plan}</b>\nمبلغ: <b>{price} تومان</b>\nموجودی حساب شما: {balance} تومان\n\nوقتی زمان یا حجم سرویس به پایان برسد، این بسته از موجودی شما خریده می‌شود."
AUTO_RENEW_OFF = "✅ تمدید خودکار این سرویس خاموش شد."
AUTO_RENEW_UNAVAILABLE = "تمدید خودکار برای این سرویس در دسترس نیست."
AUTO_RENEW_STAYS_ON = "\nℹ️ تمدید خودکار روشن می‌ماند و با پایان سرویس، بسته از موجودی شما خریده می‌شود. اگر نمی‌خواهید، آن را در صفحه سرویس خاموش کنید."
BTN_AUTO_RENEW_YES = "✅ روشن شود"
BTN_AUTO_RENEW_NO = "خاموش شود"
```

- [ ] **Step 5:** Run `python -m unittest tests.test_auto_renew_bot tests.test_topup_resume tests.test_phase1_panel_topups tests.test_phase2_topup tests.test_phase2_notices tests.test_phase3_screens tests.test_phase4a_cancel_reserve tests.test_telegram_keyboard tests.test_activity_bot tests.test_bot_access -v`. Expected: PASS.

- [ ] **Step 6: Commit** "Automatic renewal: turn it on and off in the bot".

### Task 5: The panel

**Files:**
- Modify: `src/accounts/router.py`, `src/accounts/schemas.py` (`AccountResponse` only), `src/messages.py`, `panel/src/pages/settings/Telegram.js`, `panel/src/pages/users/details.js`, `panel/src/pages/accounts/details.js`, `panel/src/ui/fa.json`, `tests/test_activity_complete.py` (`ROUTES`), `tests/test_route_access.py`
- Test: `tests/test_auto_renew_panel.py`, `panel/src/pages/settings/settings.test.js`, `panel/src/pages/accounts/accounts.test.js`, `panel/src/pages/users/users.test.js`

**Interfaces:**
- Consumes: `auto_renew.turn_off`.
- Produces: `DELETE /api/accounts/{account_id}/auto_renew -> AccountResponse` for any admin; 404 without the account. `AccountResponse` gets `auto_renew_service_id: Optional[int] = None` and `auto_renew_price: Optional[int] = None`.

- [ ] **Step 1: Write the failing tests.**

```python
def test_an_operator_turns_it_off_and_the_customer_is_told_once(self):
    # called twice: columns None, one "account.auto_renew_off" with reason "operator", one message
def test_saving_the_account_never_changes_it(self):
    # PUT with a full old body, with auto_renew_service_id both None and 99: the stored choice stays
```

```js
test('automatic renewal is saved as 0 or 1 and stays off after a reload', ...)
// stored '0' -> the select shows Off; choosing On posts { AUTO_RENEW_ENABLED: 1 }; without a stored value it shows Off
test('an account with automatic renewal shows it and can turn it off after asking', ...)
// "Automatic renewal" row with the price; the button asks first, then DELETE accounts/5/auto_renew
test('the customer page marks the services with automatic renewal', ...)
```

- [ ] **Step 2:** Run `python -m unittest tests.test_auto_renew_panel -v` and, in `panel/`, `yarn test --watchAll=false`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement the server part.** Do not add the fields to `AccountBase`, `AccountInput` or `AccountModify`: the panel sends whole accounts back. The route sends `AUTO_RENEW_OFF_BY_OPERATOR = "ℹ️ تمدید خودکار سرویس {service_title} شما توسط پشتیبانی خاموش شد."` only when `turn_off` returned True.

- [ ] **Step 4: Implement the panel part.**
  - Settings, Telegram Bot: `SelectField` `AUTO_RENEW_ENABLED`, label `Automatic renewal`, options `{ id: 0, name: t('Off') }`, `{ id: 1, name: t('On') }`, hint `Customers can let the bot buy their next package from their balance. This one works at once, without a restart.` Not a `CheckField`: settings come back as text, and the text "False" would show as ticked.
  - Account page: a `Facts` row `Automatic renewal` with the price, and a button `Turn off automatic renewal` with a `Confirm`: `The customer gets a message. Only the customer can turn it on again.`
  - Customer page: `<Chip>{t('Automatic renewal')}</Chip>` next to the time left.
  - Persian in `fa.json`; `Automatic renewal` is «تمدید خودکار».

- [ ] **Step 5:** Run the Python files `tests.test_auto_renew_panel tests.test_account_modify tests.test_route_access tests.test_activity_complete`, then in `panel/`: `yarn test --watchAll=false` and `CI=true yarn build`. Expected: PASS.

- [ ] **Step 6: Commit** "Automatic renewal: switch, status and turn-off in the panel".

### Task 6: Help, security review and the whole check

**Files:**
- Modify, in `docs/help/en` **and** `docs/help/fa`: `customers/renew.md` (new section after "Cancel a reserve"), `customers/manage-a-service.md`, `operators/reference/customer-bot.md`, `settings.md`, `accounts.md`, `users.md`, `automatic-jobs.md`, `auto-messages.md`, `operators/concepts/life-of-an-account.md`
- Modify: `docs/help/manifest.json` (add `src/telegram/user/auto_renew_handlers.py` to `customers/renew`), `docs/ROADMAP.md`

- [ ] **Step 1: Write the help** after reading `docs/help/CONTRIBUTING.md`. The customer page answers: how to turn it on and off, when the money is taken, what happens when the balance is low, the price rises or the package is gone, and that a different package turns it off. The operator pages add: the switch and that it works at once, the order in which services share a balance, the 24-hour rule, the reasons in the Activity Log, and that only the customer can turn it on. Invented numbers only.

- [ ] **Step 2: Commit, then check.** `python scripts/check_help.py --base origin/main`. Expected: no error.

- [ ] **Step 3: Run everything.** `python -m black --check src tests main.py`; `python -m unittest discover -s tests -p "test_*.py"`; in `panel/`: `yarn test --watchAll=false`. Expected: PASS.

- [ ] **Step 4: Security review** of the whole branch with `backend-design:security-reviewer`: money, forged buttons, the new route. Fix what is real, each with a test.

- [ ] **Step 5: Try it on the development database** with invented data and `ELORA_CHECK_MODE=1`: turn the switch on in the panel, run `review_accounts()` and then `process_paid_orders()` by hand from a Python shell for one ended service, and look at the account page, the Activity Log and the saved messages. No bot token in `.env`.

- [ ] **Step 6: Commit** what the review changed. Stop here: the push, the pull request and the release are the owner's decisions. The switch stays off until the owner has tested it with their own service.
