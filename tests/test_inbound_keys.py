"""The key of a customer on each type of inbound, and the jobs that keep it in x-ui."""

import base64
import unittest
import uuid
from unittest.mock import patch

from src.accounts.models import Account
from src.hosts.models import Host
from src.inbounds import accounts, refresh
from src.inbounds.keys import client_key, is_derived, is_wrong, params_of
from src.inbounds.models import Inbound
from src.inbounds.remote import is_available
from src.inbounds.schemas import InboundCreate, InboundType
from src.inbounds.service import create_inbound
from src.inbounds.x25519 import public_key_text
from src.jobs import account_jobs
from tests.test_inbound_accounts import KEY_FIELDS, AccountsCase
from tests.test_x25519 import PRIVATE, PUBLIC

UUID = "22222222-2222-4222-8222-222222222222"
AES_128, AES_256 = "2022-blake3-aes-128-gcm", "2022-blake3-aes-256-gcm"
# from `hashlib` by hand, never from the code
KEY_16 = "dF/bs1osz3gojCIjUCilhg=="
KEY_32 = "dF/bs1osz3gojCIjUCilhgH9KLK9uHwXgxuemp9PO/k="
SECRET = "eeb10ffec6c11678f943ade40906a519a3"
TUNNEL = {  # the public key from OpenSSL
    "privateKey": "eF0h/Q2jgXzfGlPNSDMcv1/PjwUGfSrJ6VuhG1zqz0E=",
    "publicKey": "/ffKCv/4Q4/oZnyhn+TKRTn3QPetJhUf6oYmDvvPqH8=",
}
FRONT = "66726f6e742e6578616d706c652e636f6d"  # front.example.com

# the type, its settings in x-ui, and the field that holds the key
TYPES = {
    "vless": ("vless", {}, "id"),
    "vmess": ("vmess", {}, "id"),
    "trojan": ("trojan", {}, "password"),
    "shadowsocks": ("shadowsocks", {"method": "aes-256-gcm"}, "password"),
    "shadowsocks 128": ("shadowsocks", {"method": AES_128}, "password"),
    "shadowsocks 256": ("shadowsocks", {"method": AES_256}, "password"),
    "hysteria": ("hysteria", {"version": 2}, "auth"),
    "tuic": ("tuic", {"server": {"sni": "t.example.com"}}, "password"),
    "masque": ("masque", {}, "password"),
    "mtproto": ("mtproto", {"fakeTlsDomain": "front.example.com"}, "secret"),
    "wireguard": ("wireguard", {}, "privateKey"),
    "amneziawg": ("amneziawg", {"server": {"jc": 3}}, "privateKey"),
}


class ClientKeyTest(unittest.TestCase):
    def key(self, protocol, settings=None, uuid_=UUID, email="1_bob"):
        params = {"protocol": protocol}
        if settings:
            params["settings"] = settings
        return client_key(params, uuid_, email)

    def test_the_key_of_each_type(self):
        for protocol, settings, key in (
            ("vless", None, {"id": UUID}),
            ("vmess", None, {"id": UUID}),
            ("trojan", None, {"password": UUID}),
            ("shadowsocks", None, {"password": UUID}),
            ("shadowsocks", {"method": "aes-256-gcm"}, {"password": UUID}),
            ("shadowsocks", {"method": AES_128}, {"password": KEY_16}),
            ("shadowsocks", {"method": AES_256}, {"password": KEY_32}),
            ("shadowsocks", {"method": "2022-blake3-chacha20-poly1305"}, None),
            ("hysteria", {"version": 1}, {"auth": UUID}),
            ("tuic", None, {"id": UUID, "password": UUID}),
            ("masque", None, {"password": UUID}),
            ("mtproto", {"domain": "front.example.com"}, {"secret": SECRET + FRONT}),
            (
                "mtproto",
                {"domain": "b\u00fccher.example"},
                {"secret": SECRET + "62c3bc636865722e6578616d706c65"},
            ),
            ("mtproto", None, None),
            ("wireguard", None, TUNNEL),
            ("amneziawg", {"jc": 3}, TUNNEL),
            *((n, None, None) for n in ("http", "mixed", "tunnel", "tun", "new")),
        ):
            with self.subTest(protocol=protocol, settings=settings):
                self.assertEqual(self.key(protocol, settings), key)

    def test_an_mtproto_link_does_not_give_the_shadowsocks_key_away(self):
        secret = self.key("mtproto", {"domain": "front.example.com"})["secret"]
        secret = bytes.fromhex(secret)[1:17]
        for method in (AES_128, AES_256):
            password = self.key("shadowsocks", {"method": method})["password"]
            password = base64.b64decode(password)
            self.assertNotIn(secret, password)
            self.assertNotIn(password, secret)

    def test_tuic_takes_only_a_uuid_in_its_usual_form(self):
        self.assertIsNone(self.key("tuic", uuid_="old-name"))
        upper = "ABCDEF00-2222-4222-8222-222222222222"
        self.assertEqual(
            self.key("tuic", uuid_=upper),
            {"id": upper.lower(), "password": upper.lower()},
        )
        self.assertEqual(self.key("vless", uuid_=upper), {"id": upper})

    def test_the_private_key_of_a_tunnel(self):
        raw = base64.b64decode(self.key("wireguard")["privateKey"])
        self.assertEqual((raw[0] & 7, raw[31] & 192), (0, 64))
        others = {
            value
            for protocol, settings, _ in TYPES.values()
            if protocol not in ("wireguard", "amneziawg")
            for value in self.key(protocol, {**settings, "domain": "d"}).values()
        }
        self.assertFalse(others & set(TUNNEL.values()))
        # as for the other keys, the text of the UUID counts as it is
        upper = "ABCDEF00-2222-4222-8222-222222222222"
        self.assertEqual(
            self.key("wireguard", uuid_=upper),
            {
                "privateKey": "QEbCnTvHshRxcZIrIZh2u5uwI3g1TVBRWOO6u7tjY00=",
                "publicKey": "AvxuosKwuER9bBzUmUuTCXIT7GzibAMFoIZG2lF3aCo=",
            },
        )
        self.assertNotEqual(
            self.key("wireguard", uuid_=upper),
            self.key("wireguard", uuid_=upper.lower()),
        )

    def test_tunnel_keys_depend_on_the_inbound(self):
        for protocol in ("wireguard", "amneziawg"):
            self.assertTrue(is_derived({"protocol": protocol}))
            self.assertTrue(is_available({"protocol": protocol}))

    def test_masque_takes_no_colon_in_the_name(self):
        self.assertIsNone(self.key("masque", email="1_bob:x"))
        self.assertEqual(self.key("trojan", email="1_bob:x"), {"password": UUID})

    def test_before_the_first_read_only_the_type_is_known(self):
        self.assertEqual(
            params_of(Inbound(type=InboundType.Trojan)), {"protocol": "trojan"}
        )

    def test_what_counts_as_another_key(self):
        for protocol, client, key, wrong in (
            ("vless", {"id": "ABC"}, {"id": "abc"}, False),
            ("mtproto", {"secret": "EE"}, {"secret": "ee"}, False),
            ("trojan", {"password": "ABC"}, {"password": "abc"}, True),
            ("trojan", {"id": "x", "password": "abc"}, {"password": "abc"}, False),
            ("tuic", {"uuid": "abc", "password": "p"}, {"id": "abc"}, False),
            ("tuic", {"uuid": "x", "id": "abc"}, {"id": "abc"}, True),
            ("tuic", {"id": "abc", "password": "x"}, {"id": "abc"}, False),
            *(
                ("hysteria", {"auth": value}, {"auth": "abc"}, False)
                for value in ("", None, 5, ["x"], "***", "a**c")
            ),
            ("hysteria", {}, {"auth": "abc"}, False),
            ("wireguard", TUNNEL, TUNNEL, False),
            ("wireguard", {**TUNNEL, "publicKey": "other"}, TUNNEL, True),
            ("wireguard", {**TUNNEL, "privateKey": "other"}, TUNNEL, True),
            ("amneziawg", {"publicKey": "other"}, TUNNEL, True),
            *(
                ("wireguard", {**TUNNEL, "publicKey": value}, TUNNEL, False)
                for value in ("", None, "***")
            ),
            ("amneziawg", {"privateKey": TUNNEL["privateKey"]}, TUNNEL, False),
        ):
            with self.subTest(protocol=protocol, client=client):
                self.assertIs(is_wrong({"protocol": protocol}, client, key), wrong)


class KeyJobsTest(AccountsCase):
    def setUp(self):
        super().setUp()
        self.bob = self.add_account("bob")

    def each_type(self):
        for key, (name, (protocol, settings, field)) in enumerate(TYPES.items(), 1):
            with self.subTest(type=name):
                self.db.expunge_all()
                self.db.query(Inbound).delete()
                self.xui.inbounds.clear()
                self.inbound(key, protocol, settings)
                yield key, field
                self.xui.skipped = set()

    def inbound(self, key, protocol, settings=None, **values):
        self.xui.protocols[key] = protocol
        self.xui.settings[key] = settings or {}
        return self.add_inbound(key, None, **values)

    def run_jobs(self, *jobs):
        """The names of the changes that were sent to x-ui."""
        self.xui.calls.clear()
        with self.assertLogs("uvicorn.default", "DEBUG") as logs:
            accounts.logger.warning("one line at least")
            for job in jobs or (
                account_jobs.sync_new_accounts,
                account_jobs.clean_up_inbounds,
            ):
                job()
        self.logs = "".join(logs.output)
        for private in ("bob", self.uuid(), "Could not", "Traceback"):
            self.assertNotIn(private, self.logs)
        return [name for name in self.xui.names() if name != "get_inbound"]

    def clean_up(self):
        return self.run_jobs(account_jobs.clean_up_inbounds)

    def uuid(self):
        self.db.expunge_all()
        return self.db.query(Account).filter(Account.email == "bob").one().uuid

    def replace_link(self):
        new = str(uuid.uuid4())
        self.elsewhere(Account, self.bob.id, uuid=new)
        return new

    def assert_key(self, key):
        name = f"{key}_bob"
        params = self.saved(key * 1000).settings
        expected = client_key(params, self.uuid(), name)
        client = self.xui.client(name)
        self.assertEqual({field: client.get(field) for field in expected}, expected)

    def test_added_once_and_the_second_run_changes_nothing(self):
        for key, _ in self.each_type():
            self.assertEqual(self.run_jobs(), ["add"])
            self.assert_key(key)
            self.assertEqual(self.run_jobs(), [])

    def test_a_replaced_link_updates_once(self):
        for key, _ in self.each_type():
            self.run_jobs()
            self.replace_link()
            self.assertEqual(self.run_jobs(), ["update"])
            self.assert_key(key)
            self.assertEqual(self.run_jobs(), [])

    def test_a_replaced_link_leaves_no_old_key_on_a_tunnel(self):
        for protocol in ("wireguard", "amneziawg"):
            with self.subTest(protocol):
                self.db.expunge_all()
                self.db.query(Inbound).delete()
                self.xui.inbounds.clear()
                self.inbound(1, protocol)
                self.run_jobs()
                old = dict(self.xui.client("1_bob"))
                self.replace_link()
                self.assertEqual(self.run_jobs(), ["update"])
                client = self.xui.client("1_bob")
                self.assertNotEqual(client["privateKey"], old["privateKey"])
                self.assertNotEqual(client["publicKey"], old["publicKey"])
                self.assertEqual(
                    client["publicKey"], public_key_text(client["privateKey"])
                )
                self.assertEqual(self.run_jobs(), [])

    def test_a_wrong_public_key_alone_is_repaired(self):
        self.inbound(1, "wireguard")
        self.run_jobs()
        self.xui.client("1_bob")["publicKey"] = "other"
        self.assertEqual(self.run_jobs(), ["update"])
        self.assert_key(1)
        self.assertEqual(self.run_jobs(), [])

    def test_a_masked_or_missing_key_changes_nothing(self):
        for key, field in self.each_type():
            self.run_jobs()
            self.replace_link()
            client = self.xui.client(f"{key}_bob")
            client["id"] = "***"
            client.pop("publicKey", None)  # a tunnel has two; the other one is `field`
            for value in ("******", "", None):
                client[field] = value
                self.assertEqual(self.run_jobs(), [])
            del client[field]
            self.assertEqual(self.run_jobs(), [])

    def test_an_id_that_x_ui_drops_or_fills_is_not_compared(self):
        for key, field in self.each_type():
            protocol = self.xui.protocols[key]
            if field == "id" or protocol == "tuic":
                continue
            self.run_jobs()
            self.xui.client(f"{key}_bob")["id"] = "filled"
            self.assertEqual(self.run_jobs(), [])
            del self.xui.client(f"{key}_bob")["id"]
            self.assertEqual(self.run_jobs(), [])

    def test_an_x_ui_that_keeps_its_own_key(self):
        for key, field in self.each_type():
            self.run_jobs()
            self.xui.client(f"{key}_bob")[field] = "its-own"
            self.xui.skipped = {f"{key}_bob"}
            for _ in range(2):
                self.assertEqual(self.run_jobs(), ["update"])
            self.assertIn(f"{key}_bob", self.xui.inbounds[key])

    def test_a_wrong_zone_or_an_unknown_email_is_deleted(self):
        for key, _ in self.each_type():
            self.run_jobs()
            self.xui.add(key, f"{key}_gone")
            self.elsewhere(Account, self.bob.id, host_zone_id=2)
            self.assertEqual(self.clean_up(), ["delete"])
            self.assertEqual(self.xui.inbounds[key], {})
            self.elsewhere(Account, self.bob.id, host_zone_id=1)

    def test_a_new_method_or_domain_in_x_ui_updates_the_key(self):
        self.inbound(1, "shadowsocks", {"method": AES_128})
        self.inbound(2, "mtproto", {"fakeTlsDomain": "front.example.com"})
        self.run_jobs()
        for method, domain in (
            (AES_256, "new.example.com"),
            ("aes-256-gcm", ""),  # an older method, and x-ui's own domain
        ):
            self.xui.settings[1]["method"] = method
            self.xui.settings[2]["fakeTlsDomain"] = domain
            self.assertEqual(self.run_jobs(), ["update", "update"])
            self.assert_key(1)
            self.assert_key(2)
            self.assertEqual(self.run_jobs(), [])

    def test_a_method_without_customers_changes_no_key(self):
        self.inbound(1, "shadowsocks", {"method": AES_256})
        self.run_jobs()
        self.xui.settings[1]["method"] = "2022-blake3-chacha20-poly1305"
        self.replace_link()
        self.elsewhere(Account, self.bob.id, enable=False)
        self.assertEqual(self.run_jobs(), ["disable"])

    def test_an_unreadable_reply_updates_no_key(self):
        self.inbound(1, "shadowsocks", {"method": AES_128})
        self.run_jobs()
        self.xui.settings[1]["method"] = AES_256
        self.replace_link()
        self.xui.add(1, "1_gone")
        self.elsewhere(Account, self.bob.id, enable=False)
        with patch.object(refresh, "settings_of", side_effect=ValueError):
            self.assertEqual(self.clean_up(), ["disable", "delete"])
        self.assertEqual(self.clean_up(), ["update"])
        self.assert_key(1)

    def test_a_replaced_link_reaches_x_ui_after_an_unreadable_reply(self):
        for key, protocol in ((1, "vless"), (2, "trojan")):
            with self.subTest(protocol):
                self.inbound(key, protocol)
                self.run_jobs()
                self.replace_link()
                with patch.object(refresh, "settings_of", side_effect=ValueError):
                    self.assertEqual(self.clean_up(), ["update"] * key)
                    self.assertEqual(self.clean_up(), [])
                self.assert_key(key)

    def test_an_unread_inbound_of_another_type_gets_no_key(self):
        self.inbound(1, "hysteria")  # saved as vless
        self.xui.add(1, "1_bob", uuid="filled", auth="its-own")
        self.add_account("eve")
        with patch.object(refresh, "settings_of", side_effect=ValueError):
            self.assertEqual(self.run_jobs(), [])
        self.assertEqual(self.run_jobs(), ["add", "update"])

    def test_nobody_is_added_with_a_key_from_old_settings(self):
        self.inbound(1, "shadowsocks", {"method": AES_128})
        self.inbound(2, "mtproto", {"fakeTlsDomain": "front.example.com"})
        self.inbound(3, "trojan")
        self.run_jobs()
        self.add_account("eve")
        self.xui.settings[1]["method"] = AES_256
        sync = account_jobs.sync_new_accounts
        with patch.object(refresh, "settings_of", side_effect=ValueError):
            self.assertEqual(self.run_jobs(sync), ["add"])
        self.assertIn("3_eve", self.xui.inbounds[3])
        self.assertEqual(self.run_jobs(sync), ["add", "add"])
        self.assertEqual(len(self.xui.client("1_eve")["password"]), 44)

    def test_broken_clients_stop_no_job(self):
        self.inbound(1, "trojan")
        self.elsewhere(Account, self.add_account("eve").id, enable=False)
        clients = [None, "x", {}, {"email": 5}, {"email": ["1_x"]}]
        clients += [{"email": "1_gone"}, {"email": "1_eve", "enable": True}]
        self.xui.changes[1] = {"settings": {"clients": clients}}
        self.assertEqual(self.run_jobs(), ["add", "disable", "delete"])
        self.assertEqual(
            self.xui.calls[-2:], [("disable", ("1_eve",)), ("delete", ("1_gone",))]
        )

    def test_types_without_customers_get_none(self):
        for key, protocol in enumerate(("tun", "tunnel", "http", "mixed"), 1):
            inbound = self.inbound(key, protocol)
            inbound.settings = None  # its type is not known before the first read
            self.xui.add(key, f"{key}_gone", publicKey="k", up=5)
        self.db.commit()
        clean, sync = account_jobs.clean_up_inbounds, account_jobs.sync_new_accounts
        self.assertEqual(self.run_jobs(clean, sync), [])
        for _ in range(2):
            self.assertEqual(self.run_jobs(), [])
            self.assertEqual(self.logs.count("WARNING"), 1)  # the line of this test
            self.assertNotIn("has no key", self.logs)
        # only the sync job asks x-ui: it keeps the settings fresh
        for job in (clean, account_jobs.sync_accounts_traffic):
            self.assertEqual((self.run_jobs(job), self.xui.calls), ([], []))
        self.xui.changes[3] = {"port": 9999}
        self.run_jobs(sync)
        self.assertEqual(self.db.get(Inbound, 3000).settings["port"], 9999)
        signed_in = self.sign_ins
        account_jobs.update_client_in_all_inbounds(self.db, self.bob, True)
        account_jobs.delete_client_in_all_inbounds(self.db, self.bob)
        self.assertEqual(self.sign_ins, signed_in)

    def test_an_old_account_without_a_uuid_is_left_out_of_tuic_only(self):
        for name in ("x", "y"):
            self.elsewhere(Account, self.add_account(name).id, uuid=f"old-{name}")
        self.inbound(1, "tuic")
        self.inbound(2, "trojan")
        self.assertEqual(self.run_jobs(), ["add", "add"])
        self.assertEqual(list(self.xui.inbounds[1]), ["1_bob"])
        self.assertEqual(len(self.xui.inbounds[2]), 3)
        self.assertEqual(self.logs.count("no key for 2 account(s)"), 1)
        self.assertNotIn("old-", self.logs)

    def test_a_shared_client_gets_no_derived_key(self):
        self.inbound(5, "shadowsocks", {"method": AES_256})
        self.inbound(6, "mtproto")
        self.inbound(7, "wireguard")
        self.inbound(8, "trojan")
        self.run_jobs()
        other = dict.fromkeys(KEY_FIELDS, "other")
        for key in (5, 6, 7, 8):
            self.xui.add(key, "9_bob", uuid="o", **other)
        self.assertEqual(self.clean_up(), ["update"])
        # `client` finds the first of the four
        self.assertEqual(self.xui.calls[-1], ("update", ("9_bob",)))
        self.assertEqual(self.xui.names().index("update"), 4)

    def test_a_client_shared_by_two_inbounds_keeps_the_key_of_its_own(self):
        self.inbound(5, "shadowsocks", {"method": AES_256})
        self.inbound(8, "trojan")
        self.run_jobs()
        # one client in x-ui: an update reaches both inbounds
        shared = self.xui.inbounds[5]["5_bob"]
        self.xui.inbounds[8]["5_bob"] = shared
        shared["id"] = shared["id"].upper()
        before = dict(shared)
        for _ in range(3):
            self.assertEqual(self.run_jobs(), [])
            self.assertEqual(shared, before)
        self.replace_link()
        self.run_jobs()
        self.assert_key(5)
        self.assertEqual(shared["id"], self.uuid())
        self.assertEqual(self.run_jobs(), [])

    def test_a_shared_client_without_an_id_keeps_the_key_of_its_own(self):
        self.inbound(5, "shadowsocks", {"method": AES_256})
        self.inbound(8, "trojan")
        self.run_jobs()
        shared = self.xui.inbounds[5]["5_bob"]
        self.xui.inbounds[8]["5_bob"] = shared
        for id_ in ("", None, "***"):
            shared["id"] = id_
            self.assertEqual(self.run_jobs(), [])
        del shared["id"]
        self.xui.after["update"] = lambda: shared.pop("id", None)
        for _ in range(2):
            self.assertEqual(self.run_jobs(), [])
        self.replace_link()
        self.run_jobs()
        self.assert_key(5)
        self.assertEqual(self.run_jobs(), [])

    def test_a_replaced_link_reaches_a_client_of_another_inbound(self):
        self.inbound(8, "trojan")
        self.run_jobs()
        old = self.uuid()
        self.xui.add(8, "7_bob", uuid=old, password=old)
        new = self.replace_link()
        self.assertEqual(self.run_jobs(), ["update", "update"])
        self.assertEqual(self.xui.client("7_bob")["password"], new)

    def test_a_refused_key_still_turns_an_expired_account_off(self):
        self.inbound(1, "trojan")
        self.run_jobs()
        self.xui.client("1_bob")["password"] = "other"
        self.elsewhere(Account, self.bob.id, enable=False)
        with patch.object(self.xui, "update_client", return_value=False) as update:
            self.assertEqual(self.clean_up(), ["disable"])
        update.assert_called_once()
        self.assertIs(self.xui.client("1_bob")["enable"], False)

    def test_a_key_that_x_ui_only_says_it_took_still_turns_the_account_off(self):
        self.inbound(1, "trojan")
        self.run_jobs()
        self.xui.client("1_bob")["password"] = "other"
        self.elsewhere(Account, self.bob.id, enable=False)
        with patch.object(self.xui, "update_client", return_value=True):
            self.assertEqual(self.clean_up(), ["disable"])
        self.assertNotIn("Failed to update", self.logs)
        self.assertIs(self.xui.client("1_bob")["enable"], False)

    def test_a_client_that_always_fails_does_not_keep_the_others_waiting(self):
        self.inbound(1, "shadowsocks", {"method": AES_128})
        self.add_account("eve")
        self.run_jobs()
        self.xui.settings[1]["method"] = AES_256
        now = [100.0]
        self.xui.after["update"] = lambda: now.__setitem__(0, now[0] + 21)
        self.xui.skipped = {"1_bob"}
        with patch.object(account_jobs.time, "monotonic", lambda: now[0]):
            self.assertEqual(self.clean_up(), ["update"])
            self.assertEqual(self.xui.calls[-1], ("update", ("1_bob",)))
            # who is not in turn is still turned off or deleted
            self.elsewhere(Account, self.bob.id, enable=False)
            self.xui.add(1, "1_gone")
            self.assertEqual(self.clean_up(), ["update", "disable", "delete"])
            self.assertEqual(len(self.xui.client("1_eve")["password"]), 44)
            self.clean_up()
            self.assertEqual(self.xui.calls[1], ("update", ("1_bob",)))

    def test_the_time_limit_and_the_next_runs(self):
        self.inbound(1, "shadowsocks", {"method": AES_128})
        for name in ("eve", "ann"):
            self.add_account(name)
        self.run_jobs()
        self.xui.settings[1]["method"] = AES_256
        now = [100.0]
        self.xui.after["update"] = lambda: now.__setitem__(0, now[0] + 11)
        self.elsewhere(Account, self.bob.id + 2, enable=False)
        with patch.object(account_jobs.time, "monotonic", lambda: now[0]):
            # the last one waits for its key, but it is off at once
            self.assertEqual(self.clean_up(), ["update", "update", "disable"])
            self.assertEqual(self.clean_up(), ["update"])
            self.assertEqual(self.clean_up(), [])
        self.assertEqual(
            {len(c["password"]) for c in self.xui.inbounds[1].values()}, {44}
        )

    def test_an_inbound_that_is_switched_off_between_two_keys(self):
        self.inbound(1, "shadowsocks", {"method": AES_128})
        for name in ("eve", "ann"):
            self.add_account(name)
        self.run_jobs()
        self.xui.add(1, "1_gone")
        self.xui.settings[1]["method"] = AES_256
        self.xui.after["update"] = lambda: self.switch(False)
        self.assertEqual(self.clean_up(), ["update"])

    def test_nothing_else_is_sent_after_the_last_key_of_a_switched_off_inbound(self):
        self.inbound(1, "shadowsocks", {"method": AES_128})
        self.run_jobs()
        self.xui.add(1, "1_gone")
        self.xui.settings[1]["method"] = AES_256
        self.xui.after["update"] = lambda: self.switch(False)
        self.assertEqual(self.clean_up(), ["update"])

    def test_a_failed_save_still_gives_all_the_new_key(self):
        self.inbound(1, "shadowsocks", {"method": AES_128})
        self.add_account("eve")
        self.run_jobs()
        self.xui.settings[1]["method"] = AES_256
        self.fail_for = 1000
        self.assertEqual(self.clean_up(), ["update", "update"])
        self.assertEqual(
            {len(c["password"]) for c in self.xui.inbounds[1].values()}, {44}
        )

    def test_an_update_of_one_account(self):
        self.inbound(1, "tuic")
        self.inbound(2, "hysteria")
        self.inbound(3, "wireguard")
        self.inbound(4, "tunnel")
        self.run_jobs()
        self.xui.calls.clear()
        self.xui.get_client_stat = lambda email: {"email": email}
        account = self.db.get(Account, self.bob.id)
        sent = []
        with (
            patch.object(account_jobs, "_get_xui_for_host", return_value=self.xui),
            patch.object(self.xui, "update_client", lambda **k: sent.append(k) or True),
        ):
            account_jobs.update_client_in_all_inbounds(self.db, account, True)
        self.assertEqual(
            [(k["email"], k["key"]) for k in sent],
            [
                ("1_bob", {"id": account.uuid, "password": account.uuid}),
                ("2_bob", {"auth": account.uuid}),
                ("3_bob", client_key({"protocol": "wireguard"}, account.uuid, "")),
            ],
        )

    def test_the_saved_copy_of_tuic_does_not_change_back_and_forth(self):
        option = {
            "id": 1,
            "nodeAddress": "node.example.com",
            "tuicServer": {"sni": "other.example.com", "alpn": ["h3"]},
        }
        for node, options in ((None, None), (2, [option]), (2, None)):
            with self.subTest(node=node, options=options):
                self.db.expunge_all()
                self.db.query(Inbound).delete()
                self.xui.inbounds.clear()
                self.inbound(1, "tuic", {"server": {"sni": "t.example.com"}})
                self.xui.changes[1] = {"nodeId": node}
                with patch.object(self.xui, "list_options", lambda: options):
                    self.run_jobs(account_jobs.sync_new_accounts)
                    first = self.saved().settings
                    self.writes.clear()
                    self.run_jobs(
                        account_jobs.clean_up_inbounds, account_jobs.sync_new_accounts
                    )
                self.assertEqual(self.saved().settings, first)
                self.assertEqual(first["settings"]["sni"], "t.example.com")
                self.assertEqual([w for w in self.writes if "settings" in w], [])

    def test_the_saved_copy_of_a_tunnel_does_not_change_back_and_forth(self):
        # x-ui's options hold zeros that the inbound itself leaves out
        awg = {"publicKey": "from-options", "s3": 0, "jc": 9}
        option = {"id": 1, "wgPublicKey": "from-options", "awgServer": awg}
        for protocol, settings, name, expected in (
            ("wireguard", {"secretKey": PRIVATE}, "public_key", PUBLIC),
            ("wireguard", {"mtu": 1400}, "public_key", "from-options"),
            (
                "amneziawg",
                {"server": {"jc": 3, "privateKey": PRIVATE}},
                "publicKey",
                PUBLIC,
            ),
            ("amneziawg", {"server": {"jc": 3}}, "publicKey", "from-options"),
        ):
            with self.subTest(protocol=protocol, expected=expected):
                self.db.expunge_all()
                self.db.query(Inbound).delete()
                self.xui.inbounds.clear()
                self.inbound(1, protocol, settings)
                self.xui.changes[1] = {"nodeId": 2}
                with patch.object(self.xui, "list_options", lambda: [option]):
                    self.run_jobs(account_jobs.sync_new_accounts)
                    first = self.saved().settings
                    self.writes.clear()
                    self.run_jobs(
                        account_jobs.clean_up_inbounds,
                        account_jobs.sync_new_accounts,
                        account_jobs.clean_up_inbounds,
                    )
                self.assertEqual(self.saved().settings, first)
                self.assertEqual(first["settings"][name], expected)
                self.assertNotIn("s3", first["settings"])
                self.assertEqual([w for w in self.writes if "settings" in w], [])

    def test_one_cleanup_ends_the_question_of_the_flow(self):
        for name in ("tuic", "hysteria", "masque", "mtproto", "shadowsocks 256"):
            protocol, settings, _ = TYPES[name]
            for changes in ({}, {"streamSettings": None}):
                with self.subTest(type=name, changes=changes):
                    self.db.expunge_all()
                    self.db.query(Inbound).delete()
                    self.xui.inbounds = {1: {}}
                    self.xui.protocols[1] = protocol
                    self.xui.settings[1] = settings
                    self.xui.changes[1] = changes
                    new = create_inbound(
                        self.db,
                        self.db.get(Host, 1),
                        InboundCreate(remark="in", host_id=1, key=1),
                    )
                    self.db.commit()
                    self.assertTrue(new.flow_pending)
                    id_ = new.id
                    self.assertEqual(self.run_jobs(), ["add"])
                    self.assertIs(self.saved(id_).flow_pending, False)


if __name__ == "__main__":
    unittest.main()
