# Tunnels and shared types: implementation plan (phase 6)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task by task.

**Goal:** WireGuard and AmneziaWG inbounds get their customers' keys from the account's UUID and have links with the address that x-ui assigns; HTTP, Mixed, Tunnel and TUN inbounds can be added. With that, every x-ui type can be added.

**Architecture:** `src/inbounds/keys.py` stays the one place that knows a customer's key; it now also works out WireGuard public keys (`src/inbounds/x25519.py`). A small table holds the tunnel address per account and inbound; the sync job fills it from the reply it already downloads. `writer.py` writes the links.

**Tech stack:** Python 3.13, FastAPI 0.125, Pydantic v1, SQLAlchemy 2.0, Alembic, unittest; React 18, MUI 5.

**Spec:** `docs/superpowers/specs/2026-12-24-merged-inbounds-design.md`: "Parameters saved per type", "Customer keys", phase 6.

## Global constraints

- No `match`, no `X | Y` unions. Black. No new dependency.
- 3x-ui is GPL-3.0: do not copy its code, test data or examples into this repository.
- Public repository: only invented names, addresses and keys. Logs, errors and the activity log hold no email, key, address or reply of x-ui.
- Never saved, returned or logged: a server's private key, subnets, customers' keys.
- Links and keys of all types that exist today do not change by one character.
- x-ui's "success" is no proof; the next read is. Jobs keep the host's lock, `one_at_a_time` and `still_on` as they are, and hold no transaction while x-ui is asked.
- Two runs of the jobs in a row change nothing, for every type.
- `fastapi_responses` never ends when two module functions call each other: no mutual recursion.
- Committed Alembic revisions are never edited. Never `Base.metadata.create_all()` without `tables=` in tests.
- Help changes in English and Persian in the same pull request.

## Decisions

- **Correction of the spec:** x-ui works out a customer's public key only when it *adds* the customer. On an *update* without a public key it keeps the old one, so a replaced subscription link would leave the old key working and the new link dead. Elora sends both keys and compares both.
- **X25519 in plain Python:** about 20 lines after RFC 7748, checked with the test vectors of the RFC, results cached. `cryptography` would be a new dependency for one function. It is not constant-time; the only caller works on Elora's own server, with no answer whose time an outsider could measure per key.
- **The server's public key** comes from the reply of the inbound itself (its `secretKey`, or AmneziaWG's `publicKey`, else `privateKey`), in memory only. x-ui does the same for its options row. So no extra request, and cleanup and sync read the same value. The options row counts only when the reply has no key, and a saved key stays when a read has none.
- **Clients shared between inbounds:** x-ui keeps its own keys and addresses for a client on two tunnel inbounds. `is_derived` is true for both types, and an address is taken only from the client named exactly `<inbound key>_<account email>`.
- **Preshared key and keepalive** are not saved: Elora never sets them. The help says not to set a preshared key in x-ui for Elora's customers.
- **More devices per customer** (x-ui 3.13) are left out: a link holds the first device.
- **HTTP and Mixed** use the first account that everybody shares. Their links are hidden until an owner confirms.
- **Shadowsocks 2022 with ChaCha stays unavailable.** The spec says "may"; newer x-ui versions turn such inbounds into AES, and a visible personal link must not silently become a shared one, or the other way round.
- **Older x-ui:** WireGuard with customers needs x-ui 3.4.2 or newer, AmneziaWG 3.8. On an older one no address comes back, so there is no link. The help says so; no version check.

## Review focus

1. A link replaced in Elora: x-ui (which keeps the old public key when none is sent) ends with the new pair, in one update, and the third run sends nothing.
2. A reply without a server key, without `allowedIPs`, with `0.0.0.0/0`, garbage or 200 addresses: the saved key stays, no wrong address is saved, no link breaks another one.
3. x-ui gives a freed address to another customer, or a customer comes back with another address: no link keeps a stale one after the next run.
4. A newline in the name, `I1`, DNS or allowed IPs of an AmneziaWG inbound: no link. A new line could open `[Interface]` again, whose `PostUp` runs as root.
5. A shared (HTTP, Mixed) link: never visible without the confirmation, whatever the way (new host, copied host, new link, edit, copy, switch, old form), and never in the subscription of a customer who is off, expired or out of traffic.

---

### Task 1: Keys for tunnels, and the server's public key

**Files:** create `src/inbounds/x25519.py`, `tests/test_x25519.py`; modify `src/inbounds/keys.py`, `src/inbounds/remote.py` (`_wireguard`, `_amneziawg`), `src/inbounds/refresh.py` (`apply_reply`: keep a saved key), `tests/test_inbound_keys.py` and the test files of reading and refreshing.

**Produces:**

```python
# x25519.py
def public_key(private: bytes) -> bytes      # RFC 7748, base point 9; clamps; ValueError unless 32 bytes; cached
def public_key_text(private: str) -> str     # base64 or 64 hex digits in, standard base64 out; "" when unreadable

# keys.py
client_key(params, uuid, email)  # wireguard, amneziawg: {"privateKey": ..., "publicKey": ...}
```

The private key is SHA-256 of `"elora-wireguard:" + uuid`, clamped, in standard base64 with padding. The same for both types.

- [ ] **Step 1: Tests first.** RFC 7748 section 6.1 (both key pairs) and section 5.2's first vector where it applies to the base point; wrong lengths; the private key is already clamped and differs from every other derived key of the same UUID; upper and lower case of a UUID give what `client_key` gives today for other derived types (same rule). `is_wrong` compares both fields: wrong public key with the right private key is wrong; masked, empty or missing says nothing. `is_derived` is true for both.
- [ ] **Step 2:** The fake x-ui of the job tests gets x-ui's rule for these types: on an update an empty key keeps the stored one, and nothing derives the public key. Test "review focus 1" with it, and that an update which sends only the private key would fail this test.
- [ ] **Step 3:** Reading: public key from `secretKey`, else `publicKey`, else `pubKey` (WireGuard: x-ui's own link has the one derived from `secretKey`), from the server block's `publicKey` or `privateKey` (AmneziaWG), then the options row. No private key in `params` for any input, also with odd types. A reply without a key keeps the saved `public_key`/`publicKey`; a reply with another key replaces it. Cleanup and sync, one after the other, do not change the saved copy back and forth.
- [ ] **Step 4:** Implement, run the test files, black, commit.

### Task 2: Tunnel addresses, and WireGuard and AmneziaWG links

**Files:** create the Alembic revision and `tests/test_tunnel_addresses.py`; modify `src/inbounds/models.py`, `src/inbounds/accounts.py` or a new `src/inbounds/addresses.py`, `src/jobs/account_jobs.py`, `src/inbounds/writer.py`, `src/inbounds/links.py`, `src/subscription/router.py`, `src/hosts/check.py` (`UDP_NETWORKS`), the migration tests.

**Consumes:** `client_key` for both types. In `writer._own_format`, `_user(*keys.values())` must not put the public key into a link.

**Produces:** table `inbound_address`: `account_id`, `inbound_id` (both primary key, both with `ON DELETE CASCADE`, `inbound_id` indexed), `address` `String(128)` not null.

```python
def save_addresses(db, inbound, clients) -> None   # the rows of this inbound = what x-ui says now; commits
def address_of(db, account_id) -> Dict[int, str]   # by inbound id, one query for /sub
```

- [ ] **Step 1: The table.** Migration up from the last head and one step down; `python scripts/previous_release_head.py` still works. Deleting an account, an inbound or a host leaves no row and does not fail; test it with foreign keys on in SQLite. Look for every place that deletes accounts, also in bulk.
- [ ] **Step 2: `save_addresses`.** Only clients named `<key>_<email>` whose account is in the host's zone. `allowedIPs` may be a list or text with commas; each entry must be one host address (`ipaddress`, `/32` or `/128`, or without a mask, which gets one); others are dropped, at most four stay; joined with `,`. No usable entry: no row. Rows whose client is gone are deleted. It writes only what changed, and only while the inbound still has the same id, key and host as when it was read (as `_save` in `refresh.py` checks). Rows are also gone when the inbound's id in x-ui or its host changes: find where `settings` is emptied.
- [ ] **Step 3: The jobs.** `sync_new_accounts` and `clean_up_inbounds` call it for the two types after a reply that could be read, before they change anything, and never with a transaction open while x-ui is asked. An error here must not stop the accounts of the inbound.
- [ ] **Step 4: Links.** `write` and `write_link` get `tunnel_address: Optional[str]`. Without one: `NoLink("x-ui has not given this customer an address yet.")`. Previews use `10.0.0.2/32`, so the form shows no false problem. Without a server key: `NoLink("The server's public key is missing.")`.
  - WireGuard: `wireguard://<private key>@<address>:<port>?…#<name>` with `publickey`, `address`, `mtu`, `dns` and `fm`, blank ones left out, sorted and escaped as the other links.
  - AmneziaWG: `vpn://` + URL-safe base64 without padding of the configuration text. Lines, order and conditions as x-ui writes them (compare with its example in the scratchpad): always `MTU` (the saved one, else 1420 less S4, at least 1280; check the default in x-ui), `Jc`, `Jmin`, `Jmax`, `S1`, `S2`; `S3` and `S4` only above 0; `H1` to `H4` with 1 to 4 when blank; empty DNS stays empty; allowed IPs `0.0.0.0/0, ::/0` when blank. **Every line** is checked for control characters, also line and paragraph separators, before it is encoded.
  - Both: `defaults()` gives `network` = the type and `security` = `none`; add them to `UDP_NETWORKS`.
- [ ] **Step 5: `/sub`:** one query for the addresses, only when the zone has such an inbound; a missing address costs only that link.
- [ ] **Step 6:** Compare with x-ui's two examples with `scratchpad/golden.py` (outside the repository), tests, black, commit.

### Task 3: HTTP, Mixed, Tunnel and TUN

**Files:** modify `src/inbounds/remote.py`, `src/inbounds/keys.py`, `src/inbounds/writer.py`, `src/inbounds/links.py`, `src/inbounds/service.py`, `src/inbounds/router.py`, `src/inbounds/switch.py`, `src/hosts/save.py`, `src/subscription/router.py`, `src/jobs/account_jobs.py`, `src/inbounds/accounts.py`; tests beside the present ones.

**Produces:** in `keys.py`: `SHARED_TYPES = ("http", "mixed")`, `NO_LINK_TYPES = ("tunnel", "tun")`, `has_accounts(params) -> bool` (false for both groups).

- [ ] **Step 1: Links.** `http://user:password@address:port#name` and `socks5://…` for Mixed, each part escaped on its own, without the user part when the inbound needs no sign-in. Sign-in needed but no usable account: `NoLink("The inbound has no account to sign in with.")`. HTTP with TLS: `NoLink("Elora cannot write a link for this security.")`.
- [ ] **Step 2: Hidden until confirmed.** A link of a shared type starts hidden on every path (first link of a new host, copied host, copy, switch). `POST` and `PUT /inbound-links` that would show it (`enable`, whatever `develop` is, because anybody can add `?develop=true` to their own address) answer 409 with `{"code": "shared_account", "message": ...}` unless the query has `confirm_shared=true`. A link that is already on at this inbound is not asked about again, also when it changes between test and normal. The message: `Everybody uses the same account on this inbound. Elora cannot count its traffic, and someone who saved the link can go on using it after their service has ended.`
- [ ] **Step 3: `/sub`** leaves such links out for an account that is off, past its expiry, or out of traffic. Use the present rules for "expired" and "out of traffic"; do not write new ones.
- [ ] **Step 4: Tunnel and TUN** can be added and get no first link. `POST /inbound-links` for them answers 400 `This type has no links.`
- [ ] **Step 5: Jobs.** For types without accounts: the saved settings and the contact stay fresh, nothing is added, updated or deleted, no warning on each run. Turning such an inbound or its host off, and deleting it, finishes at once, without `Turning off` for ever.
- [ ] **Step 6:** `is_available` is true for all of x-ui's types except Shadowsocks 2022 with ChaCha, and false for an unknown type. For each of the 14 types one test reads a full invented inbound and checks that nothing outside the spec's tables is saved. Tests, black, commit.

### Task 4: Panel and help

**Files:** `panel/src/pages/inbounds/`, `panel/src/pages/hosts/` and their tests; `docs/help/en`, `docs/help/fa`, the manifest; the spec.

- [ ] **Step 1: Link form.** WireGuard, AmneziaWG, HTTP and Mixed: only name, address, port, visibility. Type names: WireGuard, AmneziaWG, HTTP, Mixed, Tunnel, TUN.
- [ ] **Step 2: Shared account.** On 409 `shared_account` the form asks with the server's message, and "Show the link" sends it again with `confirm_shared=true`. Cancel keeps what was typed.
- [ ] **Step 3: Notes.** WireGuard and AmneziaWG: "Most VPN apps do not read this link. Customers need the WireGuard or AmneziaWG app, or an app that supports it." Tunnel and TUN: "This type has no customers and no links."
- [ ] **Step 4: Host form.** All types can be ticked. A note at HTTP and Mixed that their links start hidden.
- [ ] **Step 5: Help**, both languages: what each type does; that a new customer's tunnel link appears after about a minute; x-ui versions; no preshared key; the risk of shared accounts; ChaCha.
- [ ] **Step 6: The spec:** correct the public key and the source of the server's key; ChaCha stays unavailable.
- [ ] **Step 7:** Panel tests, prettier, eslint, `CI=true` build, `check_help.py` against `origin/main` and `origin/claude/more-inbound-types`. Commit.

## Before the pull request

Whole-branch review (most capable model), security review (keys, addresses, shared accounts, `PostUp`), the migration and simultaneous saves on PostgreSQL, whole backend and panel tests. Base of the pull request: `claude/more-inbound-types`.
