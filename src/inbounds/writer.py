"""Writes a customer's link from the saved x-ui settings and the link's own values.

The formats follow 3x-ui v3.13.0. Nothing here reads the database, and `params`
(what `read_inbound` returns) is never changed.
"""

import base64
import hashlib
import ipaddress
import json
import re
from typing import Any, Dict, List, NamedTuple, Optional
from urllib.parse import quote, quote_plus

from src.inbounds.keys import (
    NO_LINK_TYPES,
    SHADOWSOCKS_2022_BYTES,
    SHARED_TYPES,
    TUNNELS,
    client_key,
)

# control characters, and halves of a pair, which cannot be written as UTF-8
UNSAFE_TEXT = re.compile("[\x00-\x1f\x7f\ud800-\udfff]")
# and every other character that some reader takes for a new line
UNSAFE_LINE = re.compile("[\x00-\x1f\x7f-\x9f\u2028\u2029\ud800-\udfff]")

# They have one transport and one security: a link has no values of its own for these
OWN_FORMATS = ("hysteria", "tuic", "masque", "mtproto", *TUNNELS, *SHARED_TYPES)
TYPES = ("vless", "vmess", "trojan", "shadowsocks", *OWN_FORMATS)
NO_LINKS = "This type has no links."
SECURITIES = ("none", "tls", "reality")
NETWORKS = ("tcp", "ws", "grpc", "kcp", "httpupgrade", "xhttp")
PATH_NETWORKS = ("ws", "httpupgrade", "xhttp")
FINGERPRINTS = (
    "none",
    "chrome",
    "firefox",
    "safari",
    "ios",
    "android",
    "edge",
    "360",
    "qq",
    "random",
    "randomized",
    "randomizednoalpn",
    "unsafe",
)


class NoLink(ValueError):
    """The message is shown to the admin, so it never quotes a value."""


class Own(NamedTuple):
    """The link's own values. None means: as in x-ui."""

    address: Optional[str] = None
    port: Optional[int] = None
    security: Optional[str] = None
    network: Optional[str] = None
    sni: Optional[str] = None
    host: Optional[str] = None
    path: Optional[str] = None
    fingerprint: Optional[str] = None
    alpns: Optional[List[str]] = None
    pbk: Optional[str] = None
    sid: Optional[str] = None
    spx: Optional[str] = None


def uses_path(network: Optional[str], transport: Dict[str, Any]) -> bool:
    return network in PATH_NETWORKS or (
        network == "tcp" and transport.get("header_type") == "http"
    )


def defaults(params: Dict[str, Any], host_address: str) -> Own:
    """What each blank field means now."""
    kind, settings = params["protocol"], params.get("settings") or {}
    network, security = params.get("network"), params["security"]
    if kind in OWN_FORMATS:
        network = kind
        plain = kind in ("mtproto", *TUNNELS, *SHARED_TYPES)
        security = "none" if plain else "tls"
    transport = params.get("transport") or {}
    if kind == "masque":
        transport = settings
    elif not uses_path(network, transport):
        transport = {}
    values = (params.get(security) or {}) if security != "none" else {}
    if kind == "tuic":
        values = settings
    fingerprint = _fingerprint(kind, values)
    internal = params["internal_only"]
    return Own(
        address=None if internal else params.get("address") or host_address or None,
        port=None if internal else params["port"],
        security=security,
        network=network,
        sni=values.get("sni"),
        host=transport.get("host"),
        path=transport.get("path"),
        fingerprint=fingerprint,
        alpns=values.get("alpn"),
        pbk=values.get("public_key"),
        sid=values.get("short_id"),
        spx=values.get("spider_x"),
    )


def _fingerprint(kind: str, values: Dict[str, Any]) -> Optional[str]:
    # the cipher suites work only with this one; Hysteria links do not name them
    suites = values.get("cipher_suites") and kind != "hysteria"
    return values.get("fingerprint") or ("unsafe" if suites else None)


def write(
    params: Dict[str, Any],
    own: Own,
    *,
    host_address: str,
    uuid: str,
    email: str,
    flow: Optional[str],
    name: str,
    shadowrocket: bool = False,
    tunnel_address: Optional[str] = None,
) -> str:
    """Raises NoLink when no working link can be written. `email` is the customer's
    name on the server, `tunnel_address` what x-ui gave them there."""
    kind, settings = params["protocol"], params.get("settings") or {}
    blank = defaults(params, host_address)
    address, port = own.address or blank.address, own.port or blank.port
    network, security = own.network or blank.network, own.security or blank.security
    _check(kind, settings, network, security)
    if not address or not port:
        raise NoLink(
            "The inbound listens only on its own server. "
            "Enter the address and port that customers use."
            if params["internal_only"]
            else "The address or port is missing."
        )
    if kind in SHARED_TYPES:
        return _shared_account(params, address, port, name)
    keys = client_key(params, uuid, email)
    if keys is None:
        raise NoLink("This customer cannot use this type.")
    if kind in TUNNELS:
        server_key = settings.get("public_key" if kind == "wireguard" else "publicKey")
        if not server_key:
            raise NoLink("The server's public key is missing.")
        if not tunnel_address:
            raise NoLink("x-ui has not given this customer an address yet.")
        if kind == "amneziawg":
            private = keys["privateKey"]
            return _amneziawg(settings, private, tunnel_address, address, port, name)
        values = {
            "publickey": server_key,
            "address": tunnel_address,
            "mtu": settings.get("mtu"),
            "dns": settings.get("dns"),
            "fm": _finalmask(params.get("finalmask") or {}, kind),
        }
        values = {key: value for key, value in values.items() if value}
        # the app makes a file with one value per line from it, as for AmneziaWG below
        _refuse_unsafe([address, name, values], UNSAFE_LINE)
        server = f"{_user(keys['privateKey'])}@{_url_host(address)}:{port}"
        return f"{kind}://{server}?{_query(values)}#{quote(name, safe='')}"
    if kind in OWN_FORMATS:
        return _own_format(params, own, keys, uuid, email, address, port, name)

    transport = params.get("transport") or {} if network == blank.network else {}
    if uses_path(network, transport):
        transport = {
            **transport,
            "path": own.path or transport.get("path"),
            "host": own.host or transport.get("host"),
        }
    values = _transport(network, transport)
    values.update(_security(kind, security, params, own, uuid))
    values["fm"] = _finalmask(params.get("finalmask") or {}, network)
    if has_flow(params, network, security):
        values["flow"] = flow
    values = {key: value for key, value in values.items() if value not in (None, "")}
    # `fm` is JSON text by now, where such characters are escaped: a mask may need them
    _refuse_unsafe([address, name, uuid, settings, values])

    if kind == "vmess":
        return _vmess(
            values, transport, network, security, address, port, keys["id"], name
        )

    values["type"] = network
    if security != "none" or kind != "shadowsocks":
        values["security"] = security
    if "extra" in values:
        values["extra"] = _json(values["extra"])
    if kind == "vless":
        values["encryption"] = settings.get("encryption") or "none"
    if kind == "shadowsocks":
        method, password = settings["method"], keys["password"]
        if method.startswith("2022"):
            parts = (method, settings["password"], password)
            # that app does not decode the percent signs of the standard form
            user = _base64(":".join(parts), url=True) if shadowrocket else _user(*parts)
        else:
            user = _base64(f"{method}:{password}", url=True)
        if values.get("headerType") == "http":
            obfs = f"obfs-local;obfs=http;obfs-host={values.get('host', '')}"
            for key in ("type", "headerType", "host", "path"):
                values.pop(key, None)
            values["plugin"] = obfs
    else:
        user = _user(*keys.values())
    scheme = "ss" if kind == "shadowsocks" else kind
    return (
        f"{scheme}://{user}@{_url_host(address)}:{port}?{_query(values)}"
        f"#{quote(name, safe='')}"
    )


def _shared_account(params: Dict[str, Any], address: str, port: int, name: str) -> str:
    if params["security"] != "none":
        raise NoLink("Elora cannot write a link for this security.")
    settings, server = params.get("settings") or {}, f"{_url_host(address)}:{port}"
    if settings.get("sign_in", True):
        account = [settings.get("user"), settings.get("password")]
        if not all(account):
            raise NoLink("The inbound has no account to sign in with.")
        _refuse_unsafe(account)
        server = f"{_user(*account)}@{server}"
    _refuse_unsafe([address, name])
    scheme = "http" if params["protocol"] == "http" else "socks5"
    return f"{scheme}://{server}#{quote(name, safe='')}"


def _own_format(
    params: Dict[str, Any],
    own: Own,
    keys: Dict[str, str],
    uuid: str,
    email: str,
    address: str,
    port: int,
    name: str,
) -> str:
    kind, settings = params["protocol"], params.get("settings") or {}
    if kind == "mtproto":
        values = {"server": address.strip("[]"), "port": port, "secret": keys["secret"]}
    elif kind == "tuic":
        values = {
            "congestion_control": settings.get("congestion_control"),
            "udp_relay_mode": settings.get("udp_relay_mode"),
            "alpn": ",".join(own.alpns or settings.get("alpn") or []),
            "sni": own.sni or settings.get("sni"),
            "allow_insecure": "0",
        }
    else:
        values = {"security": "tls", **_security(kind, "tls", params, own, uuid)}
    if kind == "hysteria":
        # its apps know the pins by another name, and no cipher suites
        del values["pcs"], values["cs"]
        pins = (params.get("tls") or {}).get("pins") or []
        smallest, _, largest = (settings.get("packet_size") or "").partition("-")
        values.update(
            {
                "pinSHA256": ",".join(map(_pin_as_hex, pins)),
                "obfs": settings.get("obfs"),
                "obfs-password": settings.get("obfs_password"),
                "minPacketSize": smallest,
                "maxPacketSize": largest,
                "mport": settings.get("hop_ports"),
            }
        )
    if kind == "masque":
        _refuse_unsafe(email)
        offered = values["alpn"].split(",")
        sign_in = "Basic " + _base64(f"{email}:{keys['password']}")
        values.update(
            type=kind,
            # apps refuse a list here
            alpn="h2" if "h2" in offered and "h3" not in offered else "h3",
            path=own.path or settings.get("path"),
            fm=_finalmask(params.get("finalmask") or {}, kind),
            headers=_json({"Authorization": sign_in}),
        )
    values = {key: value for key, value in values.items() if value not in (None, "")}
    _refuse_unsafe([address, name, uuid, values])

    if kind == "mtproto":
        return f"tg://proxy?{_query(values)}"
    server, scheme = f"{_url_host(address)}:{port}", kind
    if kind == "masque":
        # its apps read a "+" as a plus, not as a space
        query = _query(values).replace("+", "%20")
    else:
        server, query = f"{_user(*keys.values())}@{server}", _query(values)
    if kind == "hysteria" and settings.get("version") != 1:
        scheme = "hysteria2"
    return f"{scheme}://{server}?{query}#{quote(name, safe='')}"


AWG_OPTIONAL = {
    **{f"I{n}": f"i{n}" for n in range(1, 6)},
    "HeaderProtectionKey": "headerProtectionKey",
    "ContentPaddingAddition": "contentPaddingAddition",
    "RekeyAfterTime": "rekeyAfterTime",
    "RekeyTimeout": "rekeyTimeout",
    "RejectAfterTime": "rejectAfterTime",
    "KeepaliveTimeout": "keepaliveTimeout",
    "MaxHandshakeAttempts": "maxHandshakeAttempts",
}


def _amneziawg(
    settings: Dict[str, Any],
    private_key: str,
    tunnel_address: str,
    address: str,
    port: int,
    name: str,
) -> str:
    """The whole configuration file is the link. Lines and order as in x-ui."""
    dns = [settings[key] for key in ("primaryDns", "secondaryDns") if settings.get(key)]
    # what S4 adds to each packet must fit too
    mtu = max(1420 - max(settings.get("s4", 0), 0), 1280)
    if settings.get("mtu", 0) > 0:
        mtu = min(settings["mtu"], 65535)
    host = address.strip("[]")

    lines = [
        "[Interface]",
        f"PrivateKey = {private_key}",
        f"Address = {', '.join(tunnel_address.split(','))}",
    ]
    if dns:
        lines.append(f"DNS = {', '.join(dns)}")
    lines.append(f"MTU = {mtu}")
    for key in ("Jc", "Jmin", "Jmax", "S1", "S2"):
        lines.append(f"{key} = {settings.get(key.lower(), 0)}")
    for key in ("S3", "S4"):
        if settings.get(key.lower(), 0) > 0:
            lines.append(f"{key} = {settings[key.lower()]}")
    for number in "1234":
        value = settings.get(f"h{number}") or ""
        lines.append(f"H{number} = {value if value.strip() else number}")
    for key, field in AWG_OPTIONAL.items():
        if settings.get(field):
            lines.append(f"{key} = {settings[field]}")
    for key, field in (
        ("RandomTrailers", "randomTrailers"),
        ("DisableCookies", "disableCookies"),
    ):
        if settings.get(field):
            lines.append(f"{key} = on")
    lines += [
        "",
        f"# {name}",
        "[Peer]",
        f"PublicKey = {settings['publicKey']}",
        "AllowedIPs = "
        + ((settings.get("clientAllowedIPs") or "").strip() or "0.0.0.0/0, ::/0"),
        f"Endpoint = {f'[{host}]' if ':' in host else host}:{port}",
    ]
    # a new line could open [Interface] again, whose PostUp runs as root
    if any(map(UNSAFE_LINE.search, lines)):
        raise NoLink("A value holds a character that no link may have.")
    return "vpn://" + _base64("\n".join(lines), url=True)


def _pin_as_hex(pin: str) -> str:
    """The apps read only hex; x-ui also keeps pins in base64."""
    pin = pin.strip()
    digits = pin.replace(":", "")
    if re.fullmatch("[0-9a-fA-F]{64}", digits):
        return digits.lower()
    if re.fullmatch("[0-9a-zA-Z+/_-]{43}=?", pin):
        return base64.urlsafe_b64decode(
            pin[:43].replace("+", "-").replace("/", "_") + "="
        ).hex()
    return pin


def _check(
    kind: str, settings: Dict[str, Any], network: Optional[str], security: str
) -> None:
    if kind in NO_LINK_TYPES:
        raise NoLink(NO_LINKS)
    if kind not in TYPES:
        raise NoLink("Elora does not write links for this type yet.")
    if kind in OWN_FORMATS:
        return
    if network not in NETWORKS:
        raise NoLink("Elora cannot write a link for this network.")
    if security not in SECURITIES:
        raise NoLink("Elora cannot write a link for this security.")
    if kind == "shadowsocks":
        if security == "reality":
            raise NoLink("Shadowsocks has no links with REALITY.")
        if not settings.get("method"):
            raise NoLink("The Shadowsocks method is missing.")
        if settings["method"].startswith("2022"):
            if settings["method"] not in SHADOWSOCKS_2022_BYTES:
                raise NoLink("Elora does not support this Shadowsocks method.")
            if not settings.get("password"):
                raise NoLink("The Shadowsocks server password is missing.")


def _transport(network: str, transport: Dict[str, Any]) -> Dict[str, Any]:
    values = {
        "headerType": transport.get("header_type"),
        "path": transport.get("path"),
        "host": transport.get("host"),
    }
    if network == "grpc":
        return {
            "serviceName": transport.get("service_name"),
            "authority": transport.get("authority"),
            "mode": "multi" if transport.get("multi_mode") else None,
        }
    if network == "kcp":
        return {
            "headerType": transport.get("header_type"),
            **{key: transport.get(key) for key in ("seed", "mtu", "tti")},
        }
    if network == "xhttp":
        extra = _accepted_extra(transport.get("extra") or {})
        values.update(
            mode=transport.get("mode"),
            x_padding_bytes=extra.get("xPaddingBytes"),
            extra=extra or None,
        )
    return values


def _security(
    kind: str, security: str, params: Dict[str, Any], own: Own, uuid: str
) -> Dict[str, Any]:
    if security == "none":
        return {}
    # x-ui's values of another security must not leak into this one
    theirs = (params.get(security) or {}) if params["security"] == security else {}
    fingerprint = own.fingerprint or _fingerprint(kind, theirs)
    values = {
        "sni": own.sni or theirs.get("sni"),
        "fp": None if fingerprint == "none" else fingerprint,
    }
    if security == "tls":
        return {
            **values,
            "alpn": ",".join(own.alpns or theirs.get("alpn") or []),
            "ech": theirs.get("ech"),
            "vcn": theirs.get("verify_name"),
            "pcs": ",".join(theirs.get("pins") or []),
            "cs": theirs.get("cipher_suites"),
        }
    public_key = own.pbk or theirs.get("public_key")
    if not public_key:
        raise NoLink("The REALITY public key is missing.")
    values.update(
        pbk=public_key,
        sid=own.sid or theirs.get("short_id"),
        spx=own.spx or _spider_path(theirs.get("spider_x") or "", uuid),
        pqv=theirs.get("mldsa65_verify"),
    )
    if kind == "vless":
        values["support-x25519mlkem768"] = "true"
    return values


def _spider_path(seed: str, uuid: str) -> str:
    # Any path works. It stays the same for one customer and differs for the next;
    # x-ui does this with its own subscription ID, which Elora does not have.
    digest = hashlib.sha256(f"{seed}|{uuid}".encode()).hexdigest()[:15]
    query = seed.partition("?")[2]
    return f"/{digest}?{query}" if query else f"/{digest}"


def has_flow(params: Dict[str, Any], network: Optional[str], security: str) -> bool:
    """x-ui removes the flow from its users where these say no: a link with it fails."""
    if params["protocol"] != "vless" or params.get("disable_flow"):
        return False
    if (params.get("settings") or {}).get("encryption"):
        return True
    return all(
        one_network == "tcp" and one_security in ("tls", "reality")
        for one_network, one_security in (
            (params.get("network"), params["security"]),
            (network, security),
        )
    )


def _vmess(values, transport, network, security, address, port, uuid, name) -> str:
    # its clients know some values by other names
    kind = values.pop("headerType", None) or "none"
    if network == "kcp":
        values["path"] = values.pop("seed", None)
    elif network == "grpc":
        values["path"] = values.pop("serviceName", None)
        kind = values.pop("mode", None) or "none"
    elif network == "xhttp":
        kind = values.get("mode") or "auto"
        values.update(values.pop("extra", None) or {})
        values["mode"] = kind
    values.update(
        v="2",
        add=address.strip("[]"),
        port=port,
        id=uuid,
        net=network,
        type=kind,
        tls=security,
        scy="auto",
        ps=name,
    )
    return "vmess://" + _base64(
        _json({key: value for key, value in values.items() if value is not None})
    )


# Values that newer Xray versions refuse, or older clients need in another form


def _is(value: Any, *names: str) -> bool:
    return isinstance(value, str) and value.lower() in names


def _without_brutal(quic: Any) -> Any:
    if isinstance(quic, dict) and _is(quic.get("congestion"), "brutal"):
        return {**quic, "congestion": "bbr"}
    return quic


def _finalmask(finalmask: Dict[str, Any], network: Any) -> Optional[str]:
    accepted = _accepted_finalmask(finalmask, network)
    return _json(accepted) if accepted else None


def _dicts(value: Any) -> List[Dict[str, Any]]:
    # settings saved by an earlier version were not checked at every depth
    if not isinstance(value, list):
        return []
    return [item for item in value if isinstance(item, dict)]


def _accepted_finalmask(finalmask: Dict[str, Any], network: Any) -> Dict[str, Any]:
    result = {
        "tcp": [_with_single_range(mask) for mask in _dicts(finalmask.get("tcp"))],
        "udp": _one_socket_mask(
            [_without_xdns_brutal(mask) for mask in _dicts(finalmask.get("udp"))]
        ),
        "quicParams": finalmask.get("quicParams"),
    }
    if _is(network, "xhttp", "splithttp"):
        result["quicParams"] = _without_brutal(result["quicParams"])
    return {key: value for key, value in result.items() if value}


def _with_single_range(mask: Dict[str, Any]) -> Dict[str, Any]:
    settings = mask.get("settings")
    if mask.get("type") != "fragment" or not isinstance(settings, dict):
        return mask
    settings = dict(settings)
    for one, many in (("length", "lengths"), ("delay", "delays")):
        ranges = settings.get(many)
        if one not in settings and isinstance(ranges, list) and ranges:
            if isinstance(ranges[-1], str) and ranges[-1].strip():
                settings[one] = ranges[-1]
    return {**mask, "settings": settings}


def _without_xdns_brutal(mask: Dict[str, Any]) -> Dict[str, Any]:
    settings = mask.get("settings")
    if mask.get("type") != "xdns" or not isinstance(settings, dict):
        return mask
    if not isinstance(settings.get("resolvers"), list):
        return mask
    resolvers = [
        (
            {**one, "quicConfig": _without_brutal(one["quicConfig"])}
            if isinstance(one, dict) and "quicConfig" in one
            else one
        )
        for one in settings["resolvers"]
    ]
    return {**mask, "settings": {**settings, "resolvers": resolvers}}


def _one_socket_mask(masks: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Xray opens one of them, and only from the last place."""
    for kind in ("turn", "udphop"):
        found = [mask for mask in masks if mask.get("type") == kind]
        if found:
            others = [m for m in masks if m.get("type") not in ("turn", "udphop")]
            return others + [found[-1]]
    return masks


def _accepted_extra(extra: Dict[str, Any]) -> Dict[str, Any]:
    result = _with_accepted_posts(extra)
    if isinstance(result.get("downloadSettings"), dict):
        result["downloadSettings"] = _accepted_stream(result["downloadSettings"])
    return result


def _accepted_stream(stream: Dict[str, Any]) -> Dict[str, Any]:
    result = dict(stream)
    if isinstance(result.get("finalmask"), dict):
        network = result.get("method") or result.get("network")
        result["finalmask"] = _accepted_finalmask(result["finalmask"], network)
    for name in ("xhttpSettings", "splithttpSettings"):
        if isinstance(result.get(name), dict):
            xhttp = _accepted_extra(result[name])
            if isinstance(xhttp.get("extra"), dict):
                xhttp["extra"] = _accepted_extra(xhttp["extra"])
            result[name] = xhttp
    return result


def _with_accepted_posts(xhttp: Dict[str, Any]) -> Dict[str, Any]:
    result, name = dict(xhttp), "scMaxEachPostBytes"
    match = re.fullmatch(
        r"(-?[0-9]{1,18})(?:-(-?[0-9]{1,18}))?", str(result.get(name, ""))
    )
    if match:
        ends = [int(end) for end in match.groups() if end is not None]
        # a single 0 means Xray's own default
        if min(ends) < 1 and any(ends):
            if max(ends) < 1:
                del result[name]
            else:
                result[name] = f"1-{max(ends)}"
    return result


# Text


def _json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _base64(text: str, url: bool = False) -> str:
    data = text.encode()
    if url:
        return base64.urlsafe_b64encode(data).decode().rstrip("=")
    return base64.b64encode(data).decode()


def _query(values: Dict[str, Any]) -> str:
    return "&".join(f"{k}={quote_plus(str(v))}" for k, v in sorted(values.items()))


def _user(*parts: str) -> str:
    return ":".join(quote(part, safe="") for part in parts)


def _url_host(address: str) -> str:
    plain = address.strip("[]")
    try:
        is_v6 = ipaddress.ip_address(plain).version == 6
    except ValueError:
        is_v6 = False
    return f"[{quote(plain, safe=':')}]" if is_v6 else quote(address, safe="")


def _refuse_unsafe(value: Any, unsafe: "re.Pattern[str]" = UNSAFE_TEXT) -> None:
    if isinstance(value, dict):
        value = [*value.keys(), *value.values()]
    if isinstance(value, list):
        for item in value:
            _refuse_unsafe(item, unsafe)
    elif isinstance(value, str) and unsafe.search(value):
        raise NoLink("A value holds a character that no link may have.")
