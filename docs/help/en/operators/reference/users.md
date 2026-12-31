# Users

A user is one customer. The **Users** page shows every customer with their balance, accounts and spending. Customers are added by themselves when they start the bot, so you rarely add one by hand.

## Columns, tabs and filters

| Column | Meaning |
|---|---|
| **User** | The name, and under it the Telegram username or chat ID |
| **Referred by** | The customer who invited this one |
| **Balance** | The balance in Toman. Red means the customer owes money |
| **Accounts** | Working accounts / all accounts |
| **Bonus** | All bonuses the customer got, without reversed ones. Under it, how many friends they invited |
| **Spent** | Paid and completed orders after discounts and refunds. Under it, the sum of all paid payments |
| **Enabled** | Whether the customer is enabled |
| **Joined** | When the customer was added |

The tabs are ready-made lists:

| Tab | Who is in it |
|---|---|
| **Active customers** | Has at least one working account: on, not expired and with traffic left |
| **In debt** | The balance is below zero |
| **Has balance** | The balance is above zero |
| **Referrers** | Invited at least one friend |
| **No accounts** | Has no account |
| **New (7 days)** | Joined in the last 7 days |
| **Disabled / banned** | Not enabled, or banned |

The search box finds a customer by name, username, phone number, chat ID or ID, and also by the title, client ID or UUID of one of their accounts. **Filters** has **Enabled**, **Banned**, **Invited by a friend**, **Referred by**, the balance and the date they joined.

## Actions

At the top of the list, **New user** adds a customer and **Message several users** writes one message to the customers you choose. Press a row to open the page of a customer. It shows what waits for them, their accounts, the balance history, orders, payments, messages and invites. The other actions are there.

- The Telegram username at the top opens the chat with the customer. The chat ID is beside it.
- **Edit** changes the fields below.
- **Renew**, **Sell a reserve** and **Copy link** stand beside each account of the customer.
- **Automatic renewal** in the **Time left** column of an account means that the customer turned it on. It is shown also while the [setting](settings.md) is off.
- **Statement** lists every change of the balance.
- **New order** sells a plan to this customer.
- **New account** makes an account without an order. No money is taken.
- **Add or take money** corrects the balance or gives a bonus, with a reason.
- **Send notification** writes one message to this customer in the bot. Tick **Approve and send** to send it. Without that it waits on the **Notifications** page.
- **Delete** removes a customer who never had an order, a payment or a transaction.

## Fields

| Field | Meaning |
|---|---|
| **First name**, **Last name** | The name shown in the panel |
| **Username** | The internal name. It must be unique, 3 to 32 characters, with only English letters, digits and single underscores between them |
| **Password** | Only when adding, at least 8 characters. Leave it empty: the panel makes a random one, and customers do not sign in with it |
| **Telegram chat ID** | The number of the customer's chat with the bot. Without it the bot cannot send them messages. It must be unique |
| **Telegram username** | The Telegram name without @. It must be unique |
| **Phone number** | The phone number. It must be unique |
| **Enabled** | Off means the customer gets no campaigns. Their service and purchases do not stop |
| **Banned** | On means the services are turned off and the bot refuses the customer |
| **Force join channel** | On means the customer must join your channel before using the bot. It works only when a channel is set in the settings |

## Rules and limits

- To stop a customer, use **Banned**, not **Enabled**.
- Two customers cannot share the same username, chat ID, phone number or Telegram username. The panel then says «User already exists». A field you leave empty causes no conflict.
- The balance cannot be edited here. Record a payment, or use **Add or take money**.
- A customer with orders, payments or transactions cannot be deleted. Deleting any other customer also deletes their accounts and cannot be undone.

## Related pages

- [Help a customer](../how-to/help-a-customer.md)
- [Accounts](accounts.md)
- [Transactions](transactions.md)
