# Services

A service is a plan that customers can buy: a number of days, a data size and a price. The **Services** page is where you create and change plans.

## Fields

| Field | Meaning |
|---|---|
| **Name** | The name customers see |
| **Duration, days** | How long the plan lasts, counted from delivery |
| **Price, Toman** | The price before the discount |
| **Discount, Toman** | An amount that is always taken off the price |
| **IP limit** | How many IP addresses can use the account at the same time. This number is sent to the server; 0 means no limit |
| **Data, GB** | The traffic. 0 means unlimited |
| **Zones** | The zones where accounts of this plan can be created |
| **Enabled** | Whether customers can buy the plan |

## Actions

**New service** at the top of the page creates a plan. Press a row to open the page of a plan. There, **Edit** changes it and **Delete** removes one that has never been ordered.

The tabs show only enabled or only disabled plans.

## Rules and limits

- A plan needs at least one zone with free room. Without it, paid orders of the plan wait and are not delivered.
- When a plan has several zones, a renewal stays in the zone of the account if the plan still has that zone, even when the zone is full. Otherwise the account moves to a random zone of the plan with free room. A new account also goes to a random zone with free room.
- A plan with orders cannot be deleted. Turn off **Enabled** instead.
- A new price or duration applies to new orders. Orders that already exist keep theirs. There is one exception: a new account gets the data size the plan has when the order is delivered.
- Fewer days, less data or a lower IP limit turns off [automatic renewal](settings.md) for every customer who had it on for this plan. While the setting is on, each of them gets a message. For the data and the IP limit 0 means unlimited, so a change from 0 to a number also counts.
- If the discount is larger than the price, the plan is free.
- The bot offers at most 20 enabled plans, the shortest ones first. The free test counts as one of the 20.

## Related pages

- [Orders](orders.md)
- [Zones](zones.md)
- [Discount Codes](discount-codes.md)
