# Automatic renewal

Status: approach approved by the owner on 2026-12-30, with "ask first" after a late top-up. The points under "Calls made while writing" are new.

## Why

A customer who is happy with the service still has to act every time a package ends. Some forget, and some leave. With automatic renewal they agree once, and the bot buys the next package from their balance.

## Goals

- A customer turns it on once for a service, after seeing the package, the price and when the money is taken.
- When the time or the data ends, the bot buys the same package and the service continues on the same link.
- No surprise charge, ever.
- The owner can stop it for everyone at once.

## Not included

- Online payment, or taking money from a card. Elora has only the balance.
- Debt, discount codes, or choosing a different package for the next time.
- Turning it on for a customer from the panel. Only the customer can agree to be charged.
- A renewal without a gap. The gap is the same as for a reserve today, usually a few minutes.

## Approaches

| | How | Trade-off |
|---|---|---|
| **A. Buy when the service ends (chosen)** | The job that turns off ended services buys the package first. The existing order job delivers it | Little new code. The money stays in the balance until it is needed. Short gap, as with a reserve |
| B. Buy a reserve one day before | A daily job buys early | No gap when time ends. But data often ends first, on a day nobody can predict, and the money leaves earlier |
| C. Separate subscriptions | Own table, own schedule | More to build and keep correct. Orders and reserves already do the delivery |

## Rules

**Turning on and off**

- Off by default, for each service. Never for free tests.
- The package is the one bought last for this service, and it must be on sale. The bot stores that package and the price the customer saw.
- If the price changed between showing and confirming, the page is shown again with the new price.
- The offer is a button on the page of the service, and in the message "your service is ready".
- The customer can turn it off at any time. An operator can turn it off in the panel, and the customer is told.

**When the service ends**

1. If a reserve exists, it is used. Nothing is bought.
2. Otherwise the package is bought if it is on sale, costs no more than the accepted price, and the balance covers it. If the price fell, the customer pays the lower price.
3. If it was not bought, the service turns off as today, and the bot says why:

| Reason | What the bot does | Automatic renewal |
|---|---|---|
| Balance too low | Says how much is missing and that services that are off are deleted after a while, with a top-up button | Stays on |
| Price went up | Shows both prices, with a button to buy at the new price | Turned off |
| Package no longer sold | Asks the customer to choose another one | Turned off |
| It started less than 24 hours ago | Asks before charging again | Stays on |
| Technical error | Today's "your service ended" message with the renew button | Stays on |

**After a late top-up:** the approval message has a renew button when the balance covers the package. The bot never renews by itself at this point.

**Reminders** (3 days, last day, 80%, 95%) say that the service will renew if the balance is enough, or how much to add, or that the price or package changed. "Renew early" discount messages skip these services.

**Never:** a banned customer, a service an operator turned off or refunded, a second charge for the same end.

**Global switch:** "Automatic renewal" in Settings, Telegram Bot. Off at first, and it works at once, without a restart. While it is off: no renewals, no buttons, today's reminders. The customers' choices are kept.

**Records:** the Activity Log shows turning on, turning off with the reason, each renewal, and each failure with the reason.

## Data

Two nullable columns on `account`: `auto_renew_service_id` (set means on) and `auto_renew_price`. The previous version ignores them, so rolling back is safe.

## Safety of the money

- The order is placed **before** the service is turned off. If the server stops in between, the next run finds the paid order and does not charge again. Turning off first could lose the renewal.
- The database already allows one paid order per service, and takes money only if the balance covers it at that moment.
- An error in the renewal never stops the service from ending.

## Calls made while writing

1. **24-hour rule.** If a service that just started ends again, the bot asks. This stops a wrong traffic count or a wrong package from emptying a balance.
2. **Buying a different package turns it off,** because the customer agreed to another package and price. The "service is ready" message offers it again. A custom order without a package changes nothing.
3. **Canceling a reserve does not turn it off.** The cancel page says so.
4. **Several services share one balance.** The first one that ends is renewed first. Reminders therefore say "if your balance is enough".
5. **The renew button comes with receipt top-ups,** in the bot or approved in the panel. Money an operator adds by hand sends today's message without the button. The earlier "balance too low" message still works.
6. **A renewal sends three messages:** paid, ended and renewed, ready. Today's renewal by hand sends the first and the last.

## Start and measure

Release with the switch off, turn it on, and test with the owner's own service first. After a month, compare in the Activity Log: how many turned it on, renewals, and failures for low balance.
