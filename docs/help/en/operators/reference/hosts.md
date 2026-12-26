# Hosts

A host is one server that runs the 3x-ui panel. Elora signs in to that panel to add customers, turn them on and off, and read their traffic. The **Hosts** page keeps the sign-in details of every server.

## Fields

| Field | Meaning |
|---|---|
| **Name** | The name shown in the panel |
| **Domain** | The domain of the 3x-ui panel, without `https://`. It must be unique. Never write `localhost`, even if 3x-ui runs on the same server as Elora |
| **Port** | The port of the 3x-ui panel |
| **Type** | The kind of panel. There is one choice: `X-UI-MHSANAEI` |
| **Username**, **Password** | The sign-in of the 3x-ui panel. To use an API token, write `api_token` as the username and the token as the password |
| **IP** | The IPv4 address of the server. It must be unique |
| **API path** | Normally `/panel/api`. If the 3x-ui panel has a secret path, put it first, for example `/secret/panel/api` |
| **Zone** | The zone this server belongs to |
| **Enabled** | Off means Elora does not contact this server |
| **Master** | On means Elora uses `https`. Off means `http` |

The list shows the name, the address, the zone and the state. The tabs show only enabled or only disabled hosts, and **Filters** has the zone.

## Actions

**New host** at the top of the page adds a server. Press a row to open the page of a host, with its details and its inbounds. The other actions are there.

- **Test connection** signs in to the server and shows whether it worked, with the reason if it did not. It works on a host that is off too.
- **Edit** changes the fields.
- **Copy** makes a new host with the same inbounds and opens it. The copy is off and has an invented domain and IP, so write the real ones before you turn it on. Inbound configs are not copied.
- **Delete** removes the host, its inbounds and its inbound configs from Elora.

## Rules and limits

- Only owners can open this page.
- Turn **Master** on whenever the 3x-ui panel has a certificate. With `http` the password travels without protection.
- When a host is off, its configs disappear from the subscription of customers. People who are already connected stay connected, and Elora no longer turns them off when their time ends.
- **Delete** does not touch the server. Customers stay on it. To clean it, first use **Delete clients** on the page of each of its inbounds.
- When you move a host to another zone, the customers of the old zone are removed from it and the customers of the new zone are added.

## Related pages

- [Add a server](../how-to/add-a-server.md)
- [Inbounds](inbounds.md)
- [Zones](zones.md)
