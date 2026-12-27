"""In-memory SQLite engine for referral tests (explicit tables only)."""

import src.club.models  # noqa: F401  registers ClubScore / ClubProfile
import src.config_setting.models as config_setting_models
import src.referral.models as referral_models
from src.commerce.models import Transaction
from src.club.models import ClubProfile, ClubScore
from src.inbounds.models import Inbound, InboundAddress
from tests.campaign_db import make_engine as campaign_make_engine


def make_engine(extra_tables=()):
    return campaign_make_engine(
        extra_tables=[
            referral_models.Referral.__table__,
            ClubScore.__table__,
            ClubProfile.__table__,
            Transaction.__table__,
            config_setting_models.ConfigSetting.__table__,
            # deleting a customer locks the inbounds with their saved addresses
            Inbound.__table__,
            InboundAddress.__table__,
            *extra_tables,
        ]
    )
