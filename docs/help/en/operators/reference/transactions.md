# Transactions

A transaction is one change of a customer's balance. The **Transactions** page is the full list, and the place to correct a balance by hand.

## Columns and filters

| Column | Meaning |
|---|---|
| **User** | The customer |
| **Type** | See the next table |
| **Amount** | In Toman. Plus adds to the balance, minus takes from it |
| **Created** | When it was booked, and by whom |

| Type | When it is made |
|---|---|
| **Payment** | A payment was added |
| **Order** | An order was charged (minus), or canceled or refunded (plus) |
| **Bonus** | A top-up bonus, an invite reward or a gift you added |
| **Adjustment** | A correction by hand, or a reversed payment |

The tabs filter by type. The search box looks at the IDs and the text. **Filters** has the customer, **Order number**, **Payment number** and the dates.

## Actions

**New transaction** at the top of the page adds a correction or a gift. Press a row to open the page of a transaction. It shows your reason, who made the change, and the order or payment behind it. The other actions are there.

- **Cancel order** and **Reverse payment** are the same actions as on the page of the order or the payment.
- **Adjust** opens a new transaction with the opposite amount. It is offered for rows without an order or payment.

## Fields of a new transaction

| Field | Meaning |
|---|---|
| **Customer** | Whose balance changes |
| **Type** | **Adjustment: add to the balance**, **Adjustment: take from the balance** or **Bonus** |
| **Amount, Toman** | A whole number above zero |
| **Reason** | 3 to 300 characters. The customer sees it |

Before you save, the form shows the balance now, the change and the balance after it.

## Rules and limits

- A transaction can never be edited or deleted. Add an opposite one instead.
- The customer gets a message with your reason for every manual change.
- Taking more than the balance is allowed. The customer then owes you the difference, and the form warns you.
- Pressing **Save** twice books the change only once.

## Related pages

- [Money Report](money-report.md)
- [Correct or refund](../how-to/correct-or-refund.md)
- [Customers, orders and money](../concepts/customers-orders-and-money.md)
