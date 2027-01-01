# Accounts

An account is one VPN service of one customer. It has a link, a time limit, a traffic limit and a zone. The **Accounts** page shows all of them.

## Columns and filters

| Column | Meaning |
|---|---|
| **Customer** | Who owns the account |
| **Service** | The plan, or the title you gave it |
| **Usage** | Used traffic, the traffic limit and the used part in percent |
| **Time left** | Days until the end. Hold the pointer on it to see the start and end dates |
| **Status** | On or off |

Above the list are the numbers of active, disabled and all accounts. Test accounts are not counted there, but they are in the list. The search box finds an account by its title, client ID, UUID or customer. The tabs filter by status, and **Filters** by customer.

## Actions

At the top of the list, **New account** makes an account by hand. Press a row to open the page of an account. The other actions are there.

- **Renew** or **Sell a reserve** opens a new order for this account.
- **Add time** adds days at once, without an order. An account that ended counts from now, and turns on again if it has data left, also when an admin had turned it off.
- **Edit** changes the fields below.
- **Usage** shows download and upload by hour or by day. **Download image** saves a Persian table for the customer. On a phone the button is **Share image**.
- **Copy link** copies the subscription link.
- **Reset traffic** sets the used traffic to 0. It does not turn an account on that is off.
- **Turn off automatic renewal** is shown when the customer turned renewal on. The customer gets a message. Only the customer can turn it on again. The page of the account then also shows **Automatic renewal** with the price the customer accepted, also while the [setting](settings.md) is off.
- **Delete** removes the account for good. The customer's link stops working and no money is returned.

## Fields

| Field | Meaning |
|---|---|
| **Active** | On or off |
| **Customer** | The owner. It cannot be changed later |
| **Data limit, GB** | The traffic limit. 0 means unlimited |
| **End date** | When it ends. On a running account the buttons add days to the current end date |
| **IP limit** | How many IP addresses can use the account at the same time. 0 means unlimited |
| **Zone** | The group of servers that serves this account |
| **User title**, **Service title** | Names that help you and the customer recognize it |
| **UUID**, **Client ID** | Under **Advanced**. The identity of the account on the servers. The UUID is the last part of the subscription link |

## Rules and limits

- An account made here has no order and costs the customer nothing. To sell, create an order.
- The system turns an account off when its time or traffic ends. More days or more traffic in **Edit** does not turn it on again: turn **Active** on in the same form, use **Add time**, or sell a renewal. If you turn **Active** on without more time or traffic, the account turns off again within a minute, and [automatic renewal](settings.md) turns off for it. The customer gets a message if they had it on.
- Changes reach the servers within a minute or two.
- When you turn a host or an inbound off, its accounts are turned off there only. They stay **Active** here and work on the other hosts and inbounds of the zone. See [Hosts](hosts.md).
- A new **IP limit** on an existing account is saved in the panel, but it does not reach the servers until the link is replaced or the zone changes.
- When you change the zone, the link stays the same, but the customer must update the subscription in their app.
- Changing the UUID stops the current link and changes all keys of the customer on the servers. Send the customer the new one.
- An account with a paid reserve cannot be deleted. Cancel the reserve order first.

## Related pages

- [Help a customer](../how-to/help-a-customer.md)
- [Life of an account](../concepts/life-of-an-account.md)
- [Subscription link](subscription-link.md)
