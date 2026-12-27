# Verify a top-up

Check a receipt that a customer sent to the bot, then approve or reject it, so that the right amount reaches their balance.

## Before you start

- Open the bank account the customer paid into. The decision is about money that arrived, not about the receipt picture.
- You can decide in two places: the payment bot or the **Payments** page of the panel. In the bot, every admin who [linked Telegram](link-telegram.md) in **My profile** can decide. The result is the same.
- Several admins can get the same request. The first decision counts, and each request can be decided only once.
- Until you decide, the customer's balance does not change, and they cannot send another top-up.

## Decide in the payment bot

1. Open the new request. The bot sends the receipt first, then a card with the customer, the destination bank, the amount the customer entered and the bonus on that amount.
2. If the card says «⚠️ این رسید قبلاً در درخواست … ثبت شده است.» (this receipt was already used in another request), check that other request first.
3. Find the same amount in the bank account.
4. Press one of the three buttons:

| Button | When | What happens |
|---|---|---|
| «✅ تأیید» (approve) | The amount that arrived is the amount on the card | The balance goes up at once. There is no second question. |
| «✏️ اصلاح مبلغ» (correct the amount) | A different amount arrived | Send the real amount in Toman. The bot shows the amount, the bonus and the total. Press «✅ تأیید نهایی» (final approval) to finish. |
| «❌ رد» (reject) | The money did not arrive, or the receipt is not valid | Choose a reason, write your own (up to 300 characters), or choose «بدون دلیل» (no reason). Nothing is rejected until you choose. |

To see the open requests again, send `/pending`. It lists the 10 newest. A card opened from this list comes without the receipt picture. To leave a step you started, send `/cancel`. A step you leave open closes by itself after 15 minutes.

## Decide in the panel

1. Open **Waiting**, or the **Pending** tab of **Payments**. A top-up from the bot shows the amount the customer entered.
2. Press the row to open the payment. A yellow note warns you if the customer also sent the same amount another time.
3. To approve: check **Amount that arrived** and correct it if needed. The page shows the balance after it, with the bonus. Press **Approve**.
4. To reject: press **Reject** and confirm. The customer is told, but without a reason. To give a reason, reject in the payment bot.

The panel does not show the receipt picture. It is in the payment bot.

## How the bonus is calculated

Each bank account can have a bonus rule: **Bonus above, Toman** and **Bonus percent**. The bonus is added only when the approved amount is **more than** the threshold. An amount equal to the threshold gets no bonus.

Example with invented numbers: threshold 1,000,000 and 10 percent. An approved amount of 1,500,000 adds a bonus of 150,000, so the balance goes up by 1,650,000. An approved amount of 1,000,000 adds no bonus.

If you correct the amount, the bonus is calculated again on the corrected amount.

Only owners can change bank accounts and their bonus rules, in the panel and in the bot.

## Check that it worked

- If you decided in the payment bot, the card changes to «✅ تأیید شد» (approved), «✅ با اصلاح مبلغ تأیید شد» (approved with a corrected amount) or «❌ رد شد» (rejected), and its buttons disappear. If you decided in the panel, the card in the bot stays as it was. So do the cards of the other admins. Their buttons only answer that the request was already decided.
- In **Payments**, the status is **Paid** or **Canceled**. The column **Verified by** shows who decided, for example **Approved by sara** or **Rejected by sara**. Older payments may show no name.
- **Activity Log**, which only owners can open, has an entry with the decision, who made it and the amounts.
- After an approval, **Transactions** has a row for the payment and, if there is one, a second row for the bonus.
- The customer gets a message with the tracking number. For an approval it gives the amount and what was added to the balance. For a rejection it gives your reason, if you chose one.

## If something goes wrong

- **The bot says the request was already decided.** Another admin decided it, you decided it in the other place, or the customer canceled it. Nothing changed because of your press.
- **You approved by mistake.** A paid payment cannot be edited. Use **Reverse payment** on the page of the payment.
- **The panel asks for the amount.** Enter the amount that arrived, then press **Approve** again.
- **The card did not reach the payment bot.** The main bot sends a warning with the request number to the admins who get **System problems**. Open the payment bot once and press Start, because it cannot write to you before that. Decide it in the panel.
- **Requests are waiting too long.** When a request has waited more than 3 hours, the payment bot sends a reminder. It checks every 6 hours.

## Related pages

- [Activity Log](../reference/activity-log.md): who decided what, and when.
- [Link your Telegram](link-telegram.md)
- [Manage admins](manage-admins.md)
- [Payments](../reference/payments.md)
- [Use the payment bot](use-the-payment-bot.md)
- [Correct or refund](correct-or-refund.md)
- [Top up your balance](../../customers/top-up.md)
