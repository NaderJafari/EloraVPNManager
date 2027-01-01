# Notifications

A notification is one message to one customer in the bot. The **Notifications** page lists every message that Elora has sent or will send: reminders, order messages, campaigns and the ones you write yourself.

## Columns and filters

| Column | Meaning |
|---|---|
| **Customer** | Who gets it |
| **Message** | The start of the text |
| **Status** | See the next table |
| **Approved** | Only approved messages are sent |
| **Type** | What the message is about, for example an order or the expiry time |
| **Modified** | The last change |

| Status | Meaning |
|---|---|
| **Pending** | Waiting to be sent |
| **Sent** | Telegram accepted it |
| **Failed** | It could not be delivered, for example because the customer blocked the bot. Its page then shows **Cannot be reached in Telegram** |
| **Canceled** | It will not be sent |

The tabs at the top filter by status. **Filters** has **Type**, **Approval**, **Customer** and **Campaign number**. When you come from the failed messages of a campaign, only that campaign is shown.

## Fields of a new notification

| Field | Meaning |
|---|---|
| **User**, **Account** | The customer, and the account if the message is about one |
| **Message** | The text. Telegram formatting tags such as `<b>` work |
| **Photo address** | A photo to send with the text: its web address or its Telegram file ID |
| **Approve and send** | Must be on, or the message waits |
| **Status**, **Type** | Under **Advanced**. Leave the status on pending to send the message |
| **Engine** | Under **Advanced**. Messages are always sent in Telegram, whatever you choose |

## Actions

- **New notification** writes a message to one customer.
- **Send campaign** opens the campaign page, for a message to many customers.
- **Message several users** on the **Users** page writes one message to a few customers you choose.
- Press a row to read the whole message. There, **Edit** changes it and **Delete** removes it from the list.

## Rules and limits

- Messages go out about every minute, up to 60 at a time. These are the default values of the server.
- System messages go out before campaign messages.
- With [automatic renewal](settings.md) on for a service, its reminders and end message say whether it will renew, or why it did not.
- Deleting or editing a sent message does not change what the customer has already received.
- If Telegram is busy, the message stays pending and is tried again. A failed message is not tried again by itself.
- A customer who has never opened the bot cannot receive a message.

## Related pages

- [Campaigns](campaigns.md)
- [Auto Messages](auto-messages.md)
- [Automatic jobs](automatic-jobs.md)
