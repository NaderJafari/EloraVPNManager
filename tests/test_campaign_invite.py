import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, quote, urlparse

from sqlalchemy.orm import sessionmaker

from src import config
from src.campaign.invite import InviteNotConfiguredError, invite_link
from src.campaign.models import Campaign
from src.campaign.schemas import CampaignContent, CampaignCreate, CampaignSegment
from src.campaign.service import (
    DuplicateCampaignError,
    create_campaign,
    create_invite_campaign,
    send_test,
    to_response,
)
from src.config_setting.models import ConfigSetting
from src.notification.models import Notification
from src.referral.settings import default_settings, share_url
from src.users.models import User
from tests.campaign_db import make_engine


class TestInviteHelpers(unittest.TestCase):
    def test_invite_link_strips_at_sign(self):
        self.assertEqual(invite_link("@elora_bot", 7), "https://t.me/elora_bot?start=7")

    def test_share_url_encodes_persian_and_specials(self):
        link = "https://t.me/elora_bot?start=7"
        text = "سلام & #vpn"
        url = share_url(link, text)
        text_part = url.split("&text=", 1)[1]
        self.assertIn("text=" + quote(text, safe=""), url)
        self.assertNotIn("&", text_part)
        self.assertNotIn("#", text_part)
        self.assertEqual(parse_qs(urlparse(url).query)["url"], [link])
        self.assertEqual(parse_qs(urlparse(url).query)["text"], [text])

    def test_share_url_places_link_at_macro(self):
        link = "https://t.me/elora_bot?start=7"
        url = share_url(link, "قبل {invite_link}\n& {invite_link} بعد")
        query = parse_qs(urlparse(url).query)
        self.assertEqual(query, {"url": [f"قبل {link}\n& {link} بعد"]})


class TestCreateInviteCampaign(unittest.TestCase):
    def setUp(self):
        self.engine = make_engine(extra_tables=[ConfigSetting.__table__])
        self.db = sessionmaker(bind=self.engine, expire_on_commit=False)()
        for n in (1, 2):
            self.db.add(
                User(
                    username=f"user{n}",
                    first_name=f"Name{n}",
                    telegram_chat_id=900 + n,
                    enable=True,
                    banned=False,
                )
            )
        self.db.commit()

    def tearDown(self):
        self.db.close()
        self.engine.dispose()

    def test_create_invite_campaign_each_user_gets_own_link(self):
        with patch.object(config, "BOT_USER_NAME", "@elora_bot"):
            campaign = create_invite_campaign(
                self.db, CampaignSegment.all, None, admin_username="admin"
            )
        settings = default_settings()
        self.assertEqual(campaign.total_recipients, 2)
        self.assertIn("{invite_link}", campaign.message)

        notifications = self.db.query(Notification).all()
        self.assertEqual(len(notifications), 2)
        messages = {n.message for n in notifications}
        self.assertEqual(len(messages), 2)
        for n in notifications:
            link = invite_link("elora_bot", n.user_id)
            self.assertIn(link, n.message)
            self.assertEqual(
                n.keyboard,
                [
                    [
                        {
                            "text": settings.button_label,
                            "url": share_url(link, settings.share_text),
                        }
                    ]
                ],
            )

    def test_missing_bot_username_refused(self):
        with patch.object(config, "BOT_USER_NAME", ""):
            with self.assertRaises(InviteNotConfiguredError):
                create_invite_campaign(
                    self.db, CampaignSegment.all, None, admin_username="admin"
                )
        self.assertEqual(self.db.query(Campaign).count(), 0)
        self.assertEqual(self.db.query(Notification).count(), 0)

    def test_bot_name_saved_in_settings_applies_without_restart(self):
        self.db.add(
            ConfigSetting(key="BOT_USER_NAME", value="@real_bot", value_type="str")
        )
        self.db.commit()
        with patch.object(config, "BOT_USER_NAME", "old_bot"):
            create_invite_campaign(
                self.db, CampaignSegment.all, None, admin_username="admin"
            )
        for n in self.db.query(Notification).all():
            self.assertIn(invite_link("real_bot", n.user_id), n.message)

    def test_bot_name_that_is_not_a_username_is_refused(self):
        for bad in ("https://t.me/elora_bot", "elora bot", "<b>elora_bot"):
            with patch.object(config, "BOT_USER_NAME", bad):
                with self.assertRaises(InviteNotConfiguredError):
                    create_invite_campaign(
                        self.db, CampaignSegment.all, None, admin_username="admin"
                    )
        self.assertEqual(self.db.query(Notification).count(), 0)

    def test_invite_twice_within_window_is_duplicate(self):
        with patch.object(config, "BOT_USER_NAME", "elora_bot"):
            create_invite_campaign(
                self.db, CampaignSegment.all, None, admin_username="admin"
            )
            with self.assertRaises(DuplicateCampaignError):
                create_invite_campaign(
                    self.db, CampaignSegment.all, None, admin_username="admin"
                )

    def _send_copy(self, campaign):
        """What Duplicate in the panel does: the saved content as a new campaign."""
        saved = to_response(campaign, {"pending": 1}).dict()
        data = CampaignCreate(
            name="copy",
            segment=CampaignSegment.never_bought,
            message=saved["message"],
            keyboard=saved["keyboard"],
        )
        return create_campaign(self.db, data, admin_username="admin")

    def test_copy_of_an_invite_campaign_sends_the_same_messages(self):
        for share_text in ("Come & join", "a {invite_link} b"):
            self.db.query(ConfigSetting).delete()
            self.db.add(
                ConfigSetting(
                    key="INVITE_SHARE_TEXT", value=share_text, value_type="str"
                )
            )
            self.db.commit()
            with patch.object(config, "BOT_USER_NAME", "elora_bot"):
                first = create_invite_campaign(
                    self.db, CampaignSegment.all, None, admin_username="admin"
                )
                copy = self._send_copy(first)

            def sent(campaign):
                return [
                    (n.user_id, n.message, n.keyboard)
                    for n in self.db.query(Notification)
                    .filter_by(campaign_id=campaign.id)
                    .order_by(Notification.user_id)
                ]

            self.assertEqual(len(sent(copy)), 2)
            self.assertEqual(sent(copy), sent(first))
            for user_id, message, keyboard in sent(copy):
                link = invite_link("elora_bot", user_id)
                self.assertIn(link, message)
                self.assertEqual(keyboard[0][0]["url"], share_url(link, share_text))
            self.db.query(Notification).delete()

    def test_link_in_a_normal_campaign_needs_the_bot_name(self):
        for content in (
            {"message": "{invite_link}"},
            {
                "message": "Hi",
                "keyboard": [[{"text": "a", "url": "https://a.test/?u={invite_link}"}]],
            },
        ):
            data = CampaignCreate(name="n", segment=CampaignSegment.all, **content)
            with patch.object(config, "BOT_USER_NAME", ""):
                with self.assertRaises(InviteNotConfiguredError):
                    create_campaign(self.db, data, admin_username="admin")
        self.assertEqual(self.db.query(Campaign).count(), 0)

    def test_a_name_is_never_searched_for_the_link(self):
        self.db.query(User).update({User.first_name: "{invite_link}"})
        self.db.commit()
        data = CampaignCreate(
            name="n", segment=CampaignSegment.all, message="{first_name} {invite_link}"
        )
        with patch.object(config, "BOT_USER_NAME", "elora_bot"):
            create_campaign(self.db, data, admin_username="admin")
        for n in self.db.query(Notification):
            self.assertEqual(
                n.message, "{invite_link} " + invite_link("elora_bot", n.user_id)
            )

    def test_test_send_uses_a_link_that_credits_nobody(self):
        content = CampaignContent(
            message="{invite_link}",
            keyboard=[[{"text": "a", "url": "https://a.test/?u={invite_link}"}]],
        )
        with (
            patch.object(config, "BOT_USER_NAME", "elora_bot"),
            patch("src.campaign.service.utils") as utils,
        ):
            self.assertIsNone(send_test(content, self.db, chat_id=1))
        sent = utils.bot.send_message.call_args.kwargs
        link = invite_link("elora_bot", 0)
        self.assertEqual(sent["text"], link)
        self.assertEqual(
            sent["reply_markup"].keyboard[0][0].url,
            "https://a.test/?u=" + quote(link, safe=""),
        )
        with (
            patch.object(config, "BOT_USER_NAME", ""),
            patch("src.campaign.service.utils"),
        ):
            self.assertEqual(
                send_test(content, self.db, chat_id=1),
                "Bot username is missing or invalid",
            )

    def test_room_is_kept_for_the_link(self):
        CampaignContent(message="{invite_link}" + "a" * 4032)
        with self.assertRaises(ValueError):
            CampaignContent(message="{invite_link}" + "a" * 4033)
        for button in (
            {"text": "{invite_link}", "url": "https://a.test"},
            {"text": "a", "url": "https://a.test/?u={invite_link}" + "a" * 2000},
        ):
            with self.assertRaises(ValueError):
                CampaignContent(message="m", keyboard=[[button]])

    def test_create_campaign_without_link_unchanged(self):
        data = CampaignCreate(
            name="n",
            segment=CampaignSegment.all,
            message="Hi {first_name}",
            keyboard=[[{"text": "a", "url": "https://a.test"}]],
        )
        campaign = create_campaign(self.db, data, admin_username="admin")
        self.assertEqual(campaign.keyboard, [[{"text": "a", "url": "https://a.test"}]])
        notifications = self.db.query(Notification).order_by(Notification.user_id).all()
        self.assertEqual([n.message for n in notifications], ["Hi Name1", "Hi Name2"])
        for n in notifications:
            self.assertEqual(n.keyboard, campaign.keyboard)


if __name__ == "__main__":
    unittest.main()
