# Settings

The **Settings** page holds the setup of the panel, the bots, the bank accounts and the invites. It has seven tabs. Only owners can open it.

After a change in **Basic** or **Telegram Bot**, press **Save** and then **Restart server**. The change works only after the restart. **Payment accounts**, **Automatic renewal**, **Invite Friends** and **Activity Log** work at once.

## Basic

| Field | Meaning |
|---|---|
| **Panel address** | Leave it empty. Fill it only when the panel must use another address for its data |
| **Subscription address** | The start of every customer link. It must end with `/api/sub` |

The domain and the port of the panel are not set here. You choose them when you install Elora. The page shows "Docker manages the port and the address." instead.

**Subscription address** must use a domain and port that Elora already answers on. They are the ones from the installation, in the line `ELORA_SITES` of the file `/opt/elora/compose.env`. With any other address, customer links do not open.

If the address changes, links that customers already have still point to the old address. Keep the old address working, or ask customers to take the link again from the bot.

## Payment accounts

This tab lists the bank accounts that customers pay into. **New payment account** adds one. Press a row to open an account. There you can edit it, copy its card number, see its payments or delete it.

| Field | Meaning |
|---|---|
| **Customer** | The customer record of the person who owns the account. A new account needs it |
| **First name of the owner**, **Family name of the owner**, **Bank**, **Card number** | Shown to the customer. The card number has 16 digits |
| **Account number**, **Shaba number** | Also shown to the customer, if filled. Fill both: a second account that leaves the same field empty is refused |
| **For customers who have paid at least, Toman** | Hides this account from customers whose paid payments together are less than this amount. 0 shows it to everyone |
| **Bonus above, Toman**, **Bonus percent** | A top-up above the first number gets this percent as a bonus. Empty means no bonus |
| **Least amount of a payment, Toman** | The smallest top-up the bot accepts. 0 means no minimum |
| **Most payments a day**, **Most money a day, Toman** | Only a note for you. Elora does not stop payments above them |
| **Enabled** | Off hides the account from the bot |
| **Notice for the customer** | A text shown above the bank details |

Two accounts cannot have the same bank name, card number, account number or Shaba number. For two cards of one bank, write the names a little differently.

A bank account that has payments cannot be deleted. Turn it off instead.

## Telegram Bot

| Field | Meaning |
|---|---|
| **Bot token** | The token of the customer bot |
| **Payment bot token** | The token of the payment bot. It must be a different bot |
| **Username of the support admin** | Your user name without `@`. Customers see it as support |
| **Username of the bot** | The user name of the customer bot without `@`. Invite links and code links need it |
| **Channel** | The user name of your channel without `@`. Customers can be asked to join it. The bot must be an admin there |
| **Channel address** | The link of the channel |
| Four help links | The posts of your channel that explain the connection on iPhone, Android, Windows and Mac |
| **Address of the customer guide** | The address of a guide for customers. Empty means no button |
| **Test service** | The plan given as a free test. **None** means no free test. A plan that is disabled for sale can be chosen too |

All links must start with `https://`.

There is no field for the admin's Telegram account. Each admin [links their own](../how-to/link-telegram.md).

## Automatic renewal

One field, **Automatic renewal**: **Off** (the default) or **On**. Press **Save**. It works at once, without a restart.

With it on, a customer can let the bot buy the same package from their balance when a service ends. Only the customer can turn it on, in the bot, for each service. You can turn it off on the page of the [account](accounts.md). What customers see is in the guide on [renewing](../../customers/renew.md).

With it off, nothing renews automatically, the bot shows no automatic renewal button on the page of a service, and reminders are the usual ones. The customers' choices are kept and work again when you turn it on. The panel still shows **Automatic renewal** on those services while it is off.

### How a renewal works

- The job that turns off ended accounts places a paid order first, then turns the account off. The order is delivered like any other, so the service is off for a few minutes.
- The price is never higher than the one the customer accepted. A lower current price is charged. No discount code is used and no debt is made.
- A reserve is used first. Nothing is bought then.
- Adding money never renews by itself. An approved receipt top-up can carry a renew button. **Add or take money** sends none.
- Test accounts, banned customers and accounts that are off before they end are not renewed.
- Services of one customer share one balance. The service that ended first is renewed first. When several end in the same run of the job, the earliest end date goes first, and accounts without an end date go last.
- A service that ended during a ban is not renewed when the ban is lifted. The customer gets the usual message that the service ended, and renewal stays on.
- When you turn **Active** on for an account that has ended, without a later end date or more data, renewal turns off and nothing is charged. The customer gets a message about it, and then the usual message that the service ended.
- If a package for the service started less than 24 hours before the service ended, it is not bought. The customer is asked instead, and renewal stays on.
- When a different package is delivered for the service, renewal turns off. The customer gets no separate message.
- When you make a [service](services.md) smaller (fewer days, less data or a lower IP limit), renewal turns off for every customer who had it on for that service. While this setting is on, each of them gets a message and can turn it on again. A higher price is checked when the service ends. A lower price, a new name or a bigger package changes nothing.

### Reasons in the Activity Log

The [Activity Log](activity-log.md) entry **Automatic renewal not done** has the result **Failed** and one of these reasons:

| Reason | Meaning | Renewal after it |
|---|---|---|
| `low` | The balance does not cover the price | On |
| `price_up` | The price is higher than the accepted one | Off |
| `not_sold` | The package is disabled | Off |
| `too_soon` | The 24-hour rule | On |
| `error` | Something went wrong. The customer gets the usual message that the service ended | On |

An entry **Automatic renewal turned off** has the reason `customer`, `operator`, `price_up`, `not_sold`, `package changed` or `package smaller`. `operator` is also the reason when an admin turned an ended account on again.

## Invite Friends

The rewards and the texts of the invites. The page on setting up Invite Friends explains each field.

## Activity Log

How many days the entries of the [Activity Log](activity-log.md) are kept. 0 keeps them forever.

## SSL

There is nothing to fill in here. The tab shows "Docker manages the https certificate." Elora gets the certificate during the installation and renews it by itself. The page on installing explains what it needs.

There is one exception: a server that was moved from the old installation and is behind a CDN. It keeps a copy of its old certificate, and Elora does not renew that copy. The guide on moving an old server explains how to replace it.

## Rules and limits

- A value saved here wins over the same value in the file `/opt/elora/.env`. If the field here is empty, the value in the file is used.
- During a restart the panel and the bots stop for a few seconds.
- Timings and limits are not on this page. They are in the file `/opt/elora/.env` on the server. After a change there, run `sudo docker restart elora-elora-1` on the server.
- The password of an admin is not here either. Each admin changes it in their own profile.

## Related pages

- [Install and update](../getting-started/install-and-update.md)
- [First setup](../getting-started/first-setup.md)
- [Set up Invite Friends](../how-to/set-up-invite-friends.md)
- [Admin commands and notices](admin-and-payment-bots.md)
- [Automatic jobs](automatic-jobs.md)
