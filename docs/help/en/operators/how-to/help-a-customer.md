# Help a customer

Solve the most common requests: find the problem, give more time, replace a link, cancel a reserve, or ban a customer.

## Before you start

Ask the customer for their Telegram username or the ID of their service. Type it in the search box of the menu and open the customer. Their page shows their accounts, orders, payments and messages.

## The service does not connect

1. Look at the accounts on the page of the customer. If the account is off, look at **Usage** and **Time left**. One of them has ended, or the customer is banned.
2. If the account is on, ask the customer to update the subscription in their app.
3. If it still does not connect, press **Copy link** and send the link again.
4. If many customers of one zone have the same problem, the server is the cause. Check it on the **Hosts** page.

## Give more time or traffic

1. Open the account.
2. To add days, press a button under **Add time**. They count at once, and an account that ended turns on again if it has data left.
3. To add traffic, press **Edit** and raise **Data limit, GB**. If the account is off, turn **Active** on.
4. Press **Save**.

This is a gift: no order is made and no money is taken.

## Replace a link that was shared

The customer can do this in the bot. They open the service in «💎 سرویس‌های من» (my services), press «🔗 تعویض لینک اشتراک» (replace the link) and confirm. The button is shown only while the service is on.

The old link stops within a few minutes. The used traffic and the time do not change. The customer must enter the new link on all their devices.

## Cancel a reserve

The customer can press «↩️ لغو بسته رزرو» (cancel the reserve) on the service in the bot. To do it yourself, open **Orders**, open the **Paid** order of that account and press **Cancel order**. The price goes back to the balance.

## Ban a customer or lift the ban

1. Open the customer and press **Edit**.
2. Turn **Banned** on and press **Save**.

Within about a minute all their services turn off and the bot tells them. Until you lift the ban they can only use the support button. They cannot buy, renew or top up. Their balance, paid orders and reserves are kept, but the days of their services keep passing.

To lift the ban, turn **Banned** off. The services that the ban turned off are turned on again, if they still have time and traffic.

## Check that it worked

- The page of the account shows the new state.
- The customer can connect after updating the subscription.

## If something goes wrong

- **The account turns off again by itself.** The time or traffic has still ended, or the customer is banned.
- **The customer does not get messages from the bot.** They may have blocked the bot, or **Telegram chat ID** is wrong.
- **The bot asks the customer to join a channel.** Turn **Force join channel** off for this customer if they cannot join.

## Related pages

- [Users](../reference/users.md)
- [Accounts](../reference/accounts.md)
- [Correct or refund](correct-or-refund.md)
- [Life of an account](../concepts/life-of-an-account.md)
