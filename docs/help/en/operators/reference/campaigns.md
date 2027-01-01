# Campaigns

A campaign is one message to many customers. The **Campaigns** page lists your campaigns and how far each one has gone.

## Columns

| Column | Meaning |
|---|---|
| **Campaign** | The name you gave it. Customers do not see it |
| **Created** | When you sent it |
| **Sent** | Messages sent out of the total. Press the failed number to see those messages |
| **Status** | **Sending**, **Completed** or **Canceled** |

The list refreshes by itself every 30 seconds.

## Audiences

| Audience | Who receives it |
|---|---|
| **All users** | Every customer |
| **Users with an active service** | Customers who have a working service now |
| **Users with a balance** | Customers whose balance is above 0 |
| Expired in the last days | Their service ended in the days you choose and nothing is active |
| Expiring in the next days | A service ends in the days you choose |
| **Never bought** | No purchase so far |
| Bought before, not lately | They bought before, but not in the days you choose |

Only customers who are enabled, not banned and have opened the bot are counted.

Customers who cannot be reached are left out. A customer cannot be reached after blocking the bot or deleting their Telegram account. Elora learns this from Telegram when a message to them fails. As soon as they write to the bot or press one of its buttons, campaigns include them again. The form shows how many are left out.

## Fields of a new campaign

| Field | Meaning |
|---|---|
| **Campaign name** | A name for you |
| **Audience**, **Days** | Who receives it. Days can be 1 to 365 |
| **Discount offer** | An active or scheduled offer, or **None** |
| **Message** | The text. The editor adds bold text, the place of the name and the code, and more |
| **Photo address** | The address of a photo. Leave it empty for none |
| **Buttons** | Buttons under the message, for example to open the buy menu or a link |

`{first_name}` becomes the name of the customer. `{discount_code}` becomes the code; with an offer it must be in the message. `{invite_link}` becomes the own invite link of the customer. In a button it works only as a value inside another address, such as a Telegram share link: `{invite_link}` alone as the link, or in the text of the button, is refused. The bot username must be set in the Telegram settings.

## Actions

- **New campaign** opens the form. **Send test to me** sends the message to your own linked Telegram. **Send campaign** opens a window with the number of customers before anything is sent.
- **Invite campaign** sends each customer in the audience you choose their own invite link.
- Press a row to open the page of a campaign, with its message and its numbers. **Failed: cannot be reached** is the part of the failed messages where the customer blocked the bot or deleted their account. **Duplicate** opens a new campaign with the same content; a copy of an invite campaign also gives each customer their own link. Invite campaigns sent before this was possible have no share button in their copy. **Cancel campaign** stops the messages that are not sent yet.

## Rules and limits

- Messages go out at about 60 a minute with the default settings of the server.
- A message that has been delivered cannot be taken back.
- The text can have up to 4096 characters, or 1024 with a photo. The form keeps some of that room for each name, code and invite link.
- A row can have up to 8 buttons, and a message up to 100.
- The same campaign cannot be sent again within 10 minutes while the first one is still sending.
- A draft is not saved when you leave the page.

## Related pages

- [Send a campaign](../how-to/send-a-campaign.md)
- [Set up Invite Friends](../how-to/set-up-invite-friends.md)
- [Discount Codes](discount-codes.md)
