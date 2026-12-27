# More inbound types with a customer key: implementation plan (phase 5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task by task.

**Goal:** Shadowsocks 2022, Hysteria 1 and 2, TUIC, MASQUE and MTProto inbounds can be added, get their customers' keys from the account's UUID, and have links in subscriptions.

**Architecture:** One new module, `src/inbounds/keys.py`, says which key a customer has on an inbound. The jobs send it to x-ui and compare it with what x-ui has; the link writer puts the same key in the link. Neither works a key out on its own.

**Tech stack:** Python 3.13, FastAPI 0.125, Pydantic v1, SQLAlchemy 2.0, unittest; React 18, MUI 5. No migration.

**Spec:** `docs/superpowers/specs/2026-12-24-merged-inbounds-design.md`, "Customer keys", "Parameters saved per type", phase 5.

## Global constraints

- No `match`, no `X | Y` unions. Black. No new dependency.
- 3x-ui is GPL-3.0: do not copy its code, test data or examples into this repository.
- Public repository: only invented names, addresses and keys. Logs hold no email, key, address or reply of x-ui.
- Links and keys of VLESS, VMess, Trojan and Shadowsocks with an older method do not change by one character.
- x-ui's "success" is no proof; the next read is. Jobs keep the host's lock and `still_on` as they are.
- Two runs of the jobs in a row change nothing, for every type.
- Help changes in English and Persian in the same pull request.

## Decisions

- **Shadowsocks 2022 with ChaCha** takes one key for everybody (x-ui refuses customers on it, and its newer versions turn such inbounds into AES). It is not available in this phase.
- **The `type` column** has only the four old names in its database enum. A new type is saved there as `vless`; the real type is in the saved settings, where jobs and links already read it.
- **An account whose UUID is not a UUID** (possible only for very old rows, the model refuses them now) is skipped on TUIC with one log line per run and inbound that holds a count, and its link is left out.
- **Only the type's own field is compared**, not every field Elora sends. An `id` that x-ui drops or fills for a Trojan client must not cause an update on each run.
- **TUIC's values are read from the inbound only**, not from x-ui's options row: x-ui works that row out from the same settings, and the cleanup job does not ask for it. Two sources would let the saved copy change back and forth.
- **Keys that depend on x-ui's settings (Shadowsocks of any method, MTProto) are compared, and given to new accounts, only with settings that this run read.** When the reply cannot be read, the old copy may hold an old method or domain. The keys of the other types are always compared, so a replaced link reaches x-ui; before the first read only when the reply names the type that Elora has. The rest of the cleanup goes on (as `apply_flow` does it today with `inbound.settings is not saved`).
- **Key updates have a time limit:** 20 seconds per inbound and run (`KEY_SECONDS`), then the next run goes on after the client that was tried last. A changed Shadowsocks 2022 method means one request per customer, all under the host's lock.
- **Derived keys** (Shadowsocks 2022, MTProto) are compared only when the number before `_` in the client's name is this inbound's key: a client that x-ui shares between inbounds would get another key on each of them. Keys that are the plain UUID are compared as today.
- The key always comes from the account's saved `uuid`, never from the text in the address of `/sub`.

## Review focus

1. A masked, empty or missing key in x-ui's answer: no update, no deletion.
2. An x-ui that keeps its own key although it answered success: one update per run, never a deletion.
3. A server password, method or FakeTLS domain that the admin changes in x-ui: links and keys follow on the next run.
4. An IPv6 address, a non-ASCII name, `+` and `/` in base64 keys, `:` in an email (MASQUE): correct link or none.
5. An inbound of a type without keys (WireGuard, HTTP, Tunnel ...) that is already in Elora: nothing is added; unknown clients are still cleaned as today.

---

### Task 1: Keys in one place, and the jobs use them

**Files:** create `src/inbounds/keys.py`, `tests/test_inbound_keys.py`; modify `src/inbounds/remote.py` (`_tuic`), `src/middleware/x_ui.py`, `src/jobs/account_jobs.py`; tests in the present job test files.

**Produces:**

```python
def client_key(params: Dict[str, Any], uuid: str, email: str) -> Optional[Dict[str, str]]:
    """The fields that hold this customer's key in x-ui, or None when the inbound
    has no customers of its own or cannot take this one."""

def params_of(inbound) -> Dict[str, Any]   # its settings, or {"protocol": inbound.protocol} before the first read
```

`email` is the name on the server, `<inbound key>_<account email>`.

| protocol | result |
|---|---|
| vless, vmess | `{"id": uuid}` |
| trojan | `{"password": uuid}` |
| shadowsocks, other methods or none known | `{"password": uuid}` |
| `2022-blake3-aes-128-gcm` / `2022-blake3-aes-256-gcm` | `{"password": base64(sha256("elora-shadowsocks:" + uuid)[:16 / :32])}`, standard base64 with padding |
| any other `2022` method | None |
| hysteria | `{"auth": uuid}` |
| tuic | `{"id": canonical, "password": canonical}` with `canonical = str(UUID(uuid))`; None when it is not a UUID |
| masque | `{"password": uuid}`; None when `email` holds `:` |
| mtproto | `{"secret": "ee" + sha256("elora-mtproto:" + uuid)[:16] as hex + domain as UTF-8 in hex}`, domain from `settings["domain"]` |
| everything else | None |

- [ ] Test the table with fixed expected texts (work them out once by hand with `hashlib`), a non-UUID for TUIC, a `:` for MASQUE.
- [ ] `build_client_entry`, `get_client_payload`, `add_client` and `update_client` take `key: Dict[str, str]` in place of `protocol`; they send `{"id": uuid, **key}`. `_normalize_protocol` goes if nobody uses it any more. `delete_client` takes the email only when all its callers pass one; then `extract_client_uuid` goes too. All callers and tests follow.
- [ ] `sync_new_accounts` and `update_client_in_all_inbounds`: `client_key(...)`; None means skip this account there.
- [ ] `clean_up_inbounds` (H-09): the account is found by email; a different zone or an unknown email means delete, as today. Then the key: for each field of `client_key`, x-ui's value differs, is a non-empty text and holds no `*` → one `update_client` for this client with the same arguments as today's replaced link, and nothing more for it in this run. Only `id` and `secret` are compared in lower case; for TUIC x-ui may call the id `uuid`. Absent, empty, masked or not a text → no update. `client_key` None → no comparison; the rest (enable, disable, delete) stays.
- [ ] Tests with the fake x-ui of `tests/test_inbound_accounts.py`: for each type add → second run sends nothing; a replaced UUID updates once, then nothing; a masked and an absent key send nothing and delete nothing; wrong zone deletes; x-ui that keeps its own key is updated once per run and never deleted; a changed method size and a changed FakeTLS domain update; a WireGuard and a Tunnel inbound get no clients; an unreadable reply after a method change updates no key; the time limit stops a run and the next ones finish the rest; `7_bob` on inbound 5 gets no derived key; sync, cleanup, sync leave a TUIC inbound's saved settings as they are, also on a node and when the options do not answer.
- [ ] The jobs' loops stay as phase 4 left them: `one_at_a_time(_to_ask(...))`, `_drop_if_dead` after a missing reply, `still_on` before a change. The time limit counts only the key updates of one inbound.
- [ ] Test: every new inbound has `flow_pending`. For each type without a flow (TUIC, Hysteria, MASQUE, MTProto, Shadowsocks 2022) one cleanup clears it and sends no flow request, also when `settings` holds no network or security.
- [ ] Whole backend suite, black, commit.

### Task 2: Links, and the types become available

**Files:** modify `src/inbounds/writer.py`, `src/inbounds/links.py`, `src/inbounds/remote.py` (`is_available`), `src/inbounds/models.py` (preview), `src/inbounds/switch.py`, `src/hosts/save.py` (`type`), `src/subscription/router.py`; tests `tests/test_link_writer.py`, `tests/test_inbound_links.py`, `tests/test_host_save.py`, `tests/test_host_check.py`.

**Consumes:** `client_key`. **Produces:** `write(..., uuid, email, ...)` and `write_link(link, uuid, address, remark, email)`, where `email` is the name on the server; previews use the name `customer`. `_build_inbound_links` gets the account's email and forms `<key>_<email>` with `get_account_email_prefix`.

Query values in alphabetical order, empty ones left out, name as today unless stated. The user part is percent-encoded.

- **Shadowsocks 2022:** `ss://method:server password:customer key@address:port`, the three parts percent-encoded one by one, not base64; the query as for other methods. No server password → NoLink "The Shadowsocks server password is missing."
- **Hysteria:** `hysteria2://auth@address:port` (`hysteria://` for version 1). Always `security=tls`; `sni`, `alpn`, `fp`, `ech`, `vcn` as for TLS today; `pinSHA256`: each pin as 64 lower-case hex digits when it is 32 bytes in hex (colons allowed) or any base64 form, else unchanged; `obfs`, `obfs-password`; for gecko also `minPacketSize`, `maxPacketSize`; `mport` = the hop range. No `type`, no `fm`, no `cs`, no `pcs`.
- **TUIC:** `tuic://id:password@address:port` with `congestion_control`, `udp_relay_mode`, `alpn`, `sni`, `allow_insecure=0`.
- **MASQUE:** `masque://address:port` without a user; `type=masque`, the TLS values as today with `security=tls`, `path`, `fm`; `alpn` = `h2` when h2 is offered without h3, else `h3`; `headers` = compact JSON `{"Authorization":"Basic <base64 of email:password>"}`. Spaces in the query are `%20`, never `+`.
- **MTProto:** `tg://proxy?port=…&secret=…&server=…`, no name.
- For these types the link's own address, port, SNI, ALPN and fingerprint count where the type has them; own network, security, path, host, REALITY values are ignored, except the path of MASQUE. `defaults()` gives `security` and `network` so that the panel can tell which fields count; a TUIC link reads SNI and ALPN from its settings.
- `client_key` None → NoLink "This customer cannot use this type."
- `is_available` is true for a type that `write` supports (one list in `writer.py`), false for Shadowsocks 2022 with ChaCha or an unknown 2022 method.

- [ ] Tests first: one exact link per type with invented values, IPv6, name with spaces and Persian letters, `+` and `/` in keys; every present link test stays unchanged apart from the new argument; a subscription with one inbound of each type holds one line each; a customer whose link cannot be written still gets the others.
- [ ] Compare with x-ui's own fixtures with `golden.py` in the scratchpad (extended there, not in the repository): Shadowsocks 2022, Hysteria 2 and TUIC equal; the test keys go in through a patched `client_key`.
- [ ] A new host with such an inbound can be saved (`type` column `vless`), and the first refresh changes nothing.
- [ ] Whole backend suite, black, commit.

### Task 3: Panel and help

**Files:** `panel/src/pages/inbounds/links/FollowForm.js` with its tests, the picker of the host form, `docs/help/{en,fa}` pages for hosts and inbounds.

- [ ] The link form shows only the fields that count for the type: the rules of Task 2. One place decides it, from `link_defaults`.
- [ ] Type names: Shadowsocks 2022 needs no own name; "Hysteria 2" / "Hysteria 1" by version when the panel knows it, else "Hysteria"; TUIC, MASQUE, MTProto.
- [ ] For MTProto the picker says "Opens in Telegram, not in VPN apps." The customer's link has no name.
- [ ] The spec says what became of ChaCha.
- [ ] Help: the list of types with links, keys come from the subscription link (replacing it replaces them all), which apps read them, ChaCha is not supported, older x-ui versions.
- [ ] Panel tests, CI build, `check_help.py` against both bases, commit.

## Not in this phase

WireGuard, AmneziaWG, HTTP, Mixed, Tunnel, TUN and the shared-key ChaCha method: phase 6. Not checked: a real x-ui, real apps.

## For the pull request and the help

- Inbounds of these types that are already in Elora get the new keys on the first cleanup: a link copied straight from x-ui stops working, and their links start to appear in subscriptions.
- Going back to an older version: remove the inbounds of the new types first.
