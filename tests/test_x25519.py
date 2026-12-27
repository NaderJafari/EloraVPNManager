import base64
import unittest

from src.inbounds.x25519 import public_key, public_key_text

# RFC 7748: both pairs of section 6.1, and the first round of section 5.2,
# whose point is the base point
RFC = (
    (
        "77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a",
        "8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a",
    ),
    (
        "5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb",
        "de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f",
    ),
    (
        "0900000000000000000000000000000000000000000000000000000000000000",
        "422c8e7a6227d7bca1350b3e2bb7279f7897b87bb6854b783c60e80311ae3079",
    ),
)
# made up; the public key comes from OpenSSL
PRIVATE = "oPF+exeVfSO3e5z8SjATdd6zbOQQRmwUP69C6aDUcgs="
PUBLIC = "5hsz4FzGADEi1PDSa1zEhvkmxxMkxJkHb2fxM0I11jE="


class X25519Test(unittest.TestCase):
    def test_the_vectors_of_the_rfc(self):
        for private, public in RFC:
            with self.subTest(private):
                self.assertEqual(public_key(bytes.fromhex(private)).hex(), public)

    def test_the_bits_that_the_rfc_clamps_change_nothing(self):
        private = bytearray(bytes.fromhex(RFC[0][0]))
        private[0] ^= 7
        private[31] ^= 192
        self.assertEqual(public_key(bytes(private)).hex(), RFC[0][1])

    def test_only_32_bytes(self):
        for size in (0, 31, 33, 64):
            with self.subTest(size), self.assertRaises(ValueError):
                public_key(bytes(size))

    def test_keys_as_text(self):
        for text in (
            PRIVATE,
            PRIVATE.rstrip("="),
            PRIVATE.replace("+", "-"),
            base64.b64decode(PRIVATE).hex(),
            base64.b64decode(PRIVATE).hex().upper(),
        ):
            with self.subTest(text):
                self.assertEqual(public_key_text(text), PUBLIC)

    def test_a_text_that_is_no_key(self):
        for text in (
            "",
            "=",
            "key",
            "\u06f1" * 43,
            "g" * 64,
            " " * 64,
            PRIVATE[:-2],
            PRIVATE + "AAAA",
            PRIVATE[:9] + "\n" + PRIVATE[9:],
            "AAAA" + PRIVATE,
        ):
            with self.subTest(text):
                self.assertEqual(public_key_text(text), "")


if __name__ == "__main__":
    unittest.main()
