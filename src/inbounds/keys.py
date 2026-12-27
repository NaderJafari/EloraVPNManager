"""Which key a customer has on an inbound. The jobs give it to x-ui and the links hold
it, so nothing else may work one out. It always comes from the account's saved UUID."""

import base64
import hashlib
from functools import lru_cache
from typing import Any, Dict, Optional
from uuid import UUID

from src.inbounds.x25519 import public_key_text

TUNNELS = ("wireguard", "amneziawg")
SHARED_TYPES = ("http", "mixed")  # everybody uses the same account
NO_LINK_TYPES = ("tunnel", "tun")
SHADOWSOCKS_2022_BYTES = {
    "2022-blake3-aes-128-gcm": 16,
    "2022-blake3-aes-256-gcm": 32,
}

# the jobs ask for all customers in turn: a cache smaller than that never helps. Only
# for customers, so that no private key of a server stays in memory
_customer_key = lru_cache(maxsize=65536)(public_key_text)


def params_of(inbound) -> Dict[str, Any]:
    """Its saved settings, or only the type before the first read."""
    return inbound.settings or {"protocol": inbound.protocol}


def has_accounts(params: Dict[str, Any]) -> bool:
    """Each customer has an account of their own there, so the jobs have work."""
    return params["protocol"] not in (*SHARED_TYPES, *NO_LINK_TYPES)


def _settings(params: Dict[str, Any]) -> Dict[str, Any]:
    return params.get("settings") or {}


def _is_shadowsocks_2022(params: Dict[str, Any]) -> bool:
    method = _settings(params).get("method") or ""
    return params["protocol"] == "shadowsocks" and method.startswith("2022")


def is_derived(params: Dict[str, Any]) -> bool:
    """The key also depends on the inbound, or x-ui keeps one per inbound (tunnels): a
    client that x-ui shares between inbounds would be changed on each run."""
    return params["protocol"] in ("mtproto", *TUNNELS) or _is_shadowsocks_2022(params)


def _digest(label: str, uuid: str) -> bytes:
    # a label per type: customers share MTProto links, and their secret must not hold
    # the Shadowsocks key
    return hashlib.sha256(f"elora-{label}:{uuid}".encode()).digest()


def client_key(
    params: Dict[str, Any], uuid: str, email: str
) -> Optional[Dict[str, str]]:
    """The fields that hold this customer's key in x-ui, or None when the inbound has no
    customers of its own or cannot take this one. `email` is the name on the server."""
    protocol, settings = params["protocol"], _settings(params)
    if protocol in ("vless", "vmess"):
        return {"id": uuid}
    if _is_shadowsocks_2022(params):
        size = SHADOWSOCKS_2022_BYTES.get(settings["method"])
        key = _digest("shadowsocks", uuid)[:size]
        return {"password": base64.b64encode(key).decode()} if size else None
    if protocol in ("trojan", "shadowsocks"):
        return {"password": uuid}
    if protocol == "hysteria":
        return {"auth": uuid}
    if protocol == "tuic":
        try:
            canonical = str(UUID(uuid))
        except ValueError:
            return None  # x-ui refuses all accounts of the request because of one
        return {"id": canonical, "password": canonical}
    if protocol == "masque":
        # user and password are sent as `user:password`
        return None if ":" in email else {"password": uuid}
    if protocol == "mtproto":
        domain = (settings.get("domain") or "").encode("utf-8").hex()
        secret = _digest("mtproto", uuid)[:16].hex()
        return {"secret": f"ee{secret}{domain}"} if domain else None
    if protocol in TUNNELS:
        raw = bytearray(hashlib.sha256(f"elora-wireguard:{uuid}".encode()).digest())
        # clamped as WireGuard's own tools do
        raw[0] &= 248
        raw[31] = raw[31] & 127 | 64
        private = base64.b64encode(raw).decode()
        # both: an update without the public key leaves the old one working in x-ui
        return {"privateKey": private, "publicKey": _customer_key(private)}
    return None


def is_wrong(
    params: Dict[str, Any], client: Dict[str, Any], key: Dict[str, str]
) -> bool:
    """x-ui shows another key for this client. One that is masked, empty or missing
    says nothing."""
    for field, expected in key.items():
        value = client.get(field)
        if field == "id" and params["protocol"] == "tuic":
            value = client.get("uuid") or value  # x-ui looks there first
        if not isinstance(value, str) or not value or "*" in value:
            continue
        if field in ("id", "secret"):
            value, expected = value.lower(), expected.lower()
        if value != expected:
            return True
    return False
