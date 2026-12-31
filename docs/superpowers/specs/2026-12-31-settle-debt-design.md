# Settle debt

Approved by the owner on 2026-12-31.

**Why.** Customers buy on credit and pay later. An order counts as a sale on its own day, but a payment recorded weeks later, or never, makes the money report show less received than was really paid for that month.

**What.** A customer with a negative balance gets a **Settle debt** button in the list of users and on their own page. It shows the unpaid orders and what will be recorded, asks for the bank account and the method, and then records one payment for each unpaid order.

## Rules

- A payment linked to an order pays that order. All other money pays the oldest charges first, so the debt is on the newest ones. The oldest unpaid order may be partly paid.
- Money taken by hand stands in the same line as the orders, on its own day. It has no order, so it is not settled: it stays as debt and the window says how much. Money given by hand pays for it first.
- When a payment was reversed, its order is unpaid again.
- The payment (`paid_at`) and its transaction (`created_at`) get the day the order was charged, because the money report, the statement and the totals in the bot count by the transaction's date. `Payment.created_at` and the activity log keep the real day.
- Everything is saved together or not at all, with the customer's row locked. If the orders or amounts are not the ones the admin saw, nothing is saved and the window shows the new ones. This also stops a double click.
- The customer gets one message, not one for each order.

## Approaches

1. **One payment for each order, on the day of the order** (chosen): the report is right for each month, and each order shows how it was paid.
2. The money report counts by the paid date everywhere: changes every old figure, and still needs someone to enter each payment.
3. One payment for the whole debt: only one date is possible, so a debt from several months stays wrong.

## Not included

- Settling many customers at once, or a part of a debt: record a normal payment for a part.
- An undo for the whole settlement: each payment can be reversed on its own page.
