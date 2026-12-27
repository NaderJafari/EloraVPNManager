# Settings

The **Settings** page holds the setup of the panel, the bots, the bank accounts and the invites. It has six tabs. Only owners can open it.

After a change in **Basic** or **Telegram Bot**, press **Save** and then **Restart server**. The change works only after the restart. **Payment accounts**, **Invite Friends** and **Activity Log** work at once.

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
