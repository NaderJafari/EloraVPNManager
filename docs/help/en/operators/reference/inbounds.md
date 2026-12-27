# Inbounds and links

An inbound in Elora stands for one inbound on an x-ui server. Its links are what customers get in their subscription. Both are on the **Inbounds** page of the panel, which only owners can open.

## Fields and columns

### The list of inbounds

| Column | Meaning |
|---|---|
| **Name** | The name in Elora. Customers see it only when a link has no name of its own. |
| **Host** | The x-ui server it is on. |
| **Type** | Protocol, network and security. After the first read they come from x-ui. Hysteria, TUIC, MASQUE, MTProto, WireGuard, AmneziaWG, HTTP, Mixed, Tunnel and TUN show only the protocol. |
| **Port** | The port in x-ui. It is empty until x-ui was read. |
| **Accounts** | Whether the accounts of this inbound are on. See the next table. |
| **x-ui state** | What x-ui said last. See the table below that. |
| **Links** | The number of links, or for example "1 of 3 shown" when customers do not get all of them. |

The search looks in the names of the inbound and its host, and in the name, search label, address, request host and SNI of its links, also when they come from x-ui.

### Accounts

| State | Meaning |
|---|---|
| **On** | Elora manages the accounts on this inbound, and they work. |
| **Turning off** | It is off here, but the accounts are not off on the server yet. Elora tries again by itself until it is done. |
| **Off** | The accounts are off on the server, and their last traffic is counted. |
| **Off: host is off** | The same, because the whole host is off. The inbound comes back when you turn the host on. |
| **Off, accounts may still work on the server** | Elora did not turn the accounts off on the server. You see it when the inbound was already off when you updated to the version that added this, or after **Stop trying**. Choose **Turn off on the server**. |

### x-ui state

| State | Meaning | What to do |
|---|---|---|
| **OK** | x-ui has the inbound, and it is on. | Nothing. |
| **Not read yet** | Elora has not read it from x-ui yet. | Wait, or refresh the host. |
| **Off in x-ui** | The inbound is switched off in x-ui. Customers do not get its links, except those with fixed values. | Switch it on in x-ui if customers should use it. |
| **Not reached** | The server did not answer, or refused the sign-in. | Check the server and its sign-in details on the **Hosts** page. |
| **Missing in x-ui** | x-ui has no inbound with this ID. | If it has another ID now, edit the ID here. If it is gone, delete the inbound here. |
| **Other type in x-ui** | x-ui has another protocol under this ID. | If the inbound has another ID now, edit the ID here. |
| **Host is off** | The host is off. | Turn the host on if customers should use it. |

### An inbound

| Field | Meaning |
|---|---|
| **Name** | Required, up to 128 characters. |
| **x-ui id** | The ID of the inbound in x-ui. You see it only while x-ui was not read yet, or while the inbound is missing or has another type there. |
| **Flow** | The flow for the accounts and links of this inbound. |
| **Accounts on** | Off hides the links and turns the accounts off on the server. |

### A link

A link takes its values from x-ui. When you change the port or the security in x-ui, the link changes too. A field that you fill in here always wins. An empty field shows what x-ui has now, for example "From x-ui: 443".

| Field | Meaning |
|---|---|
| **Name** | The text that names the link for the customer. Empty: the name of the inbound. |
| **Inbound** | The inbound it belongs to. You can move a link to another one. |
| **Address**, **Port** | Where the customer's app connects. Fill them in when customers connect through another address, for example a CDN. |
| **Security**, **SNI**, **Finger Print**, **ALPN** | Security of the connection. The form shows only those that the inbound uses. |
| **Request Host**, **Path** | Shown only when the network of the inbound uses them. MASQUE has only **Path**. |
| **Network**, **Public key**, **Short ID**, **SpiderX** | Shown only when the link already has its own value. |
| **Search label** | Never in the link itself. The search uses it. |
| **Show to customers** | Off: no customer gets the link. |
| **Develop (test only)** | On: customers do not get the link in their normal subscription. |

Some types have fewer fields. Besides the name, the inbound, the address, the port, the search label and the two switches, the form shows:

| Type | Fields |
|---|---|
| Hysteria | **SNI**, **Finger Print**, **ALPN** |
| TUIC | **SNI**, **ALPN** |
| MASQUE | **SNI**, **Finger Print**, **ALPN**, **Path** |
| MTProto | None. The customer's link has no name either: the name is only for you |
| WireGuard, AmneziaWG, HTTP, Mixed | None |

### Types that have links

| Type | What opens the links |
|---|---|
| VLESS, VMess, Trojan, Shadowsocks | VPN apps |
| Shadowsocks 2022 with AES | VPN apps that know it. Shadowrocket reads it only from the subscription: one link that you copy and paste there does not work |
| Hysteria 1 and 2, TUIC, MASQUE | Only VPN apps that know the type |
| MTProto | Telegram, not VPN apps |
| WireGuard, AmneziaWG | The WireGuard or AmneziaWG app, or an app that supports the type. Most VPN apps do not read these links |
| HTTP, Mixed | Apps that can use an HTTP or SOCKS5 proxy. Everybody uses the same account. See below |
| Tunnel, TUN | They have no customers and no links |

- Not every app reads every type. Try a new type in the apps that your customers use, with **Develop (test only)** on, before you show it to them.
- Shadowsocks 2022 with ChaCha is not supported, because x-ui has no customers on it, and its newer versions turn such inbounds into AES. Choose an AES method in x-ui.
- An older 3x-ui may not have all of these types. Update it if a type is missing there.
- If an inbound of a type that is new here (Shadowsocks 2022, Hysteria, TUIC, MASQUE, MTProto, WireGuard or AmneziaWG) was already in Elora before this version, Elora gives its customers new keys at the first cleanup, some minutes after the update. Links that you copied straight from x-ui then stop working. Send customers their subscription link; for MTProto, send the new `tg://` link (see "Rules and limits").
- When Elora cannot write a link, the list of links shows the reason, and customers do not get it. One example is an HTTP inbound with TLS.

### WireGuard and AmneziaWG

- Each customer has their own key and their own address inside the tunnel. x-ui chooses the address. Elora reads it from x-ui in the next round, so the link of a new customer appears about a minute after the customer is on the server.
- Elora works with 3x-ui 3.5.0 or newer, and that is enough for WireGuard. On a host that you added earlier and that still has an older 3x-ui, customers on WireGuard need at least 3.4.2. AmneziaWG needs 3.8 or newer.
- If a customer still has no link after some minutes, check the version of 3x-ui. Also check that the address range of the inbound has free addresses. When it is full, new customers get no address and no link. The list of links does not show this, because its samples use an invented address.
- Do not set a preshared key in x-ui for a customer of Elora. Elora does not know it, so the customer's link would not connect.
- Do not add a customer of Elora to a second WireGuard or AmneziaWG inbound by hand in x-ui. x-ui then keeps the old key, also after you replace the subscription link.
- If you give a customer more devices in x-ui, the link is for the first one only. The other devices keep their keys when you replace the subscription link. Remove them in x-ui if they must stop.

### HTTP and Mixed

On these types x-ui has no customers, only accounts that everybody shares. The link holds the first of these accounts. This has risks:

- Elora cannot count the traffic of this inbound for a customer.
- Customers do not get the link while their service is off, has ended or has no data left. But whoever saved the link can go on using it.
- Replacing a subscription link does not change this account. Turning the inbound or its host off in Elora, or deleting it, does not change it either. To stop saved links, change the account in x-ui or switch the inbound off there. After a change, Elora writes the new account into the link, and customers must update the subscription.

That is why the link starts hidden. It is also hidden after you copy a host, duplicate the link or switch it to x-ui, and when Elora first reads that an inbound has this type. The same happens when you move the host to another server: Elora also takes a new panel port, panel path, **Use HTTPS** or way to sign in as a move. The update to this version hides such links once, except those with fixed values. The list of links says so. To show it, edit the link, turn **Show to customers** on and press **Save**. Elora then asks. **Show the link** saves it. **Cancel** goes back to the form, and what you typed is still there. Elora also asks when **Develop (test only)** is on, because anybody can add `?develop=true` to their own subscription link and get the link.

### Tunnel and TUN

You can add them to see their state here. Elora creates no accounts on them, and they have no links.

### A link with fixed values

Links from older versions of Elora have the mark **Fixed values**. They stay exactly as they are and do not follow x-ui. Their form has all fields, and you must change them by hand when the inbound changes in x-ui. Any **Type** in them is sent to customers as VLESS.

**Switch to x-ui** turns such a link into one that follows x-ui. See [Let old links follow x-ui](../how-to/let-old-links-follow-x-ui.md).

## Actions

- **Add inbounds** opens the **Hosts** page. Edit the host there, press **Connect**, tick the inbounds and save. It creates nothing in x-ui. A new inbound gets one link that takes everything from x-ui. Tunnel and TUN get none.
- **Links** opens the links of an inbound. There you can add, edit, duplicate and delete them, and copy a sample. A sample does not work for connecting: each customer gets their own ID in the link. Only the links of HTTP and Mixed are real: whoever has one can connect.
- **Duplicate** makes a copy of a link, with " Clone" after its name and **Develop (test only)** on. Edit it and switch that off when it is ready. A copy for HTTP or Mixed also has **Show to customers** off.
- **Switch to x-ui** is on links with fixed values. It shows the old and the new link before anything changes.
- **Edit** changes the name, the flow and **Accounts on**.
- **Turn off on the server** is there only when the state is **Off, accounts may still work on the server**. It turns the accounts off there now.
- **Delete clients** deletes the accounts that Elora made on this inbound from x-ui. While **Accounts on** is on, Elora adds active accounts again. It does not work while the inbound is missing or has another type in x-ui.
- **Delete** first deletes the accounts that Elora made on this inbound from the server. Then it removes the inbound and all its links from Elora. The inbound itself stays in x-ui. If the server does not answer, nothing is removed, and you can choose **Remove from Elora only**. The accounts then stay on the server and may still work there.
- **Refresh**, in the row's actions on the **Hosts** page, reads all inbounds of that host from x-ui at once.

## Rules and limits

- One host cannot have two inbounds with the same **x-ui id**. An inbound cannot move to another host: add it on that host.
- After you add an inbound, all active accounts of its zone are added to it within about a minute. HTTP, Mixed, Tunnel and TUN get no accounts.
- Elora names its customers on the server with the **x-ui id**, an underscore and the client ID, for example `3_ali`. A client you made by hand in x-ui with a name like this is removed. Clients with other names are left alone.
- Elora reads x-ui by itself, whenever it adds new accounts. Use **Refresh** when you do not want to wait.
- Customers get a link only when the link, its inbound and its host are all on, and the link is not for testing only.
- To test a link with **Develop (test only)** on, add `?develop=true` to the end of a subscription link and open that link in your app.
- Customers see a change after their app updates the subscription.
- **Test** on the **Hosts** page says when an inbound that is on here is missing or off in x-ui.
- While an inbound is **Missing in x-ui** or has **Other type in x-ui**, Elora adds, changes and deletes no accounts on it by itself. Customers keep its links. When x-ui has the right inbound again, Elora goes on.
- When you turn **Accounts on** off, customers no longer get the links. Elora also turns the accounts off on the server, so open connections stop. When you turn it on again, the accounts work again within a few minutes. On HTTP and Mixed Elora turns nothing off on the server.
- If a server is gone and an inbound stays **Turning off**, choose **Stop trying** in the ⋮ menu of its host on the **Hosts** page.
- When you change the **Flow**, here or in the form of the host, Elora also changes it for the accounts that are already on the server. This takes a few minutes and needs 3x-ui 3.5.0 or newer. Connections may drop. Ask customers to update the subscription if they cannot connect.
- A very large inbound can take too long to delete. Turn it off first, wait until it says **Off**, and then delete it. If that fails too, choose **Remove from Elora only**: its accounts are already off.
- The customer's key on every inbound, except HTTP and Mixed, comes from the UUID of the account, the last part of the subscription link. Replacing the subscription link replaces all these keys. If someone changes the key of a customer in x-ui, Elora puts its own back.
- A customer's VPN app does not show an MTProto link, and neither does the page that opens in a browser. To send it, open the customer's subscription link in your browser with `?plain=true` at the end. The browser saves a file. Open that file in a text editor, copy the line that starts with `tg://`, and send it to the customer. It holds the key of this customer, so send it to nobody else. Send the new one after the subscription link is replaced.
- When a link has a problem, only that link is left out. Customers keep the others. The reason is in the list of links.
- When an inbound listens only on its own server, for example behind a web server, x-ui does not say where customers connect. Its first link starts hidden. Fill in **Address** and **Port**, and then turn **Show to customers** on.
- When x-ui does not answer, links keep the last values that Elora read.
- The old **Inbound Configs** page is gone. Its entries are the links here, and its address opens this page. Old entries without an inbound are not shown.

## Related pages

- [Add a server](../how-to/add-a-server.md)
- [Hosts](hosts.md)
- [Subscription link](subscription-link.md)
