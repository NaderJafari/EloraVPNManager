# Zones

A zone is a group of servers. Each account belongs to one zone and works on all servers of that zone. The **Zones** page is where you create zones and set how many accounts each one can hold.

## Fields and columns

| Field | Meaning |
|---|---|
| **Name** | The name shown in the panel |
| **Max accounts** | How many active accounts the zone can hold. 0 means no new account can be delivered to it |
| **Description** | A note for you |
| **Enabled** | A mark for you. The tabs above the list use it |

## Actions

**New zone** at the top of the page creates a zone. Press a row to open the page of a zone. It shows its hosts, inbounds and configs in one table, and has **Add a host**, **Edit** and **Delete**.

## Rules and limits

- Only owners can open this page.
- A new account from an order goes to a zone of the plan that has fewer active accounts than **Max accounts**. If all zones of the plan are full, the paid order waits until there is room.
- A renewal stays in the same zone, even when that zone is full.
- An account you make by hand on the **Accounts** page is not checked against **Max accounts**.
- Turning **Enabled** off does not stop sales or connections in the zone. To stop new accounts, set **Max accounts** to 0, or remove the zone from the plans on the **Services** page.
- A zone that has accounts or orders cannot be deleted.
- Deleting an empty zone also deletes its hosts, inbounds and inbound configs from the panel. It cannot be undone.

## Related pages

- [Servers and configs](../concepts/servers-and-configs.md)
- [Hosts](hosts.md)
- [Services](services.md)
