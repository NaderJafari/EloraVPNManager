import asyncio
import json
import unittest
from unittest.mock import Mock

from fastapi import HTTPException

from src import custom_http_exception_handler
from src.inbounds.accounts import refused


class ErrorAnswersTest(unittest.TestCase):
    def detail(self, error):
        answer = asyncio.run(custom_http_exception_handler(Mock(), error))
        self.assertEqual(answer.status_code, error.status_code)
        return json.loads(answer.body)["detail"]

    def test_a_code_reaches_the_panel_as_a_code(self):
        self.assertEqual(
            self.detail(refused("busy", "Try again")),
            {"code": "busy", "message": "Try again"},
        )

    def test_a_text_stays_a_text(self):
        self.assertEqual(self.detail(HTTPException(409, "In use")), "In use")


if __name__ == "__main__":
    unittest.main()
