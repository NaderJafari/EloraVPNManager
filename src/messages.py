from src.commerce.schemas import PaymentMethod

PAYMENT_PAID_DESCRIPTION = """
✳️ بابت پرداخت با شناسه <code>{id}</code> به روش {method}
"""

USER_BALANCE = """
💰 موجودی حساب: <code>{balance}</code> تومان
"""

ORDER_PAID_DESCRIPTION = """
✳️ بابت سفارش با شناسه <code>{id}</code>
"""

ORDER_CANCELED_REFUND_DESCRIPTION = """
↩️ بازگشت وجه سفارش با شناسه <code>{id}</code>
"""

ADJUSTMENT_DESCRIPTION = "✏️ اصلاح موجودی: {reason}"

BONUS_DESCRIPTION = "🎁 هدیه: {reason}"

PAYMENT_REVERSED_DESCRIPTION = """
↩️ لغو پرداخت با شناسه <code>{id}</code>
"""

PAYMENT_REVERSED_NOTIFICATION = """
❌ پرداخت با شناسه <code>{id}</code> لغو شد.
{change}
📝 دلیل: {reason}
💰 موجودی حساب: <code>{balance}</code> تومان
"""

DEBT_SETTLED_NOTIFICATION = """
✅ بدهی شما به مبلغ <code>{amount}</code> تومان تسویه شد.
💰 موجودی حساب: <code>{balance}</code> تومان
"""

PAYMENT_REVERSED_CHANGE = """
➖ برداشت از موجودی حساب: <code>{amount}</code> تومان
"""

ORDER_CANCELED_NOTIFICATION = """
❌ سفارش {title} با شناسه <code>{id}</code> لغو شد.
{refund}{reason}{code}
💰 موجودی حساب: <code>{balance}</code> تومان
"""

ORDER_CANCELED_REFUND_LINE = """
➕ بازگشت به موجودی حساب: <code>{amount}</code> تومان
"""

ORDER_CANCELED_REASON_LINE = """
📝 دلیل: {reason}
"""

ORDER_CANCELED_CODE_LINE = """
🎟 کد تخفیف <code>{code}</code> دوباره قابل استفاده است.
"""

ORDER_REFUNDED_NOTIFICATION = """
↩️ وجه سفارش {title} با شناسه <code>{id}</code> بازگردانده شد.

➕ بازگشت به موجودی حساب: <code>{amount}</code> تومان
{service}
📝 دلیل: {reason}
💰 موجودی حساب: <code>{balance}</code> تومان
"""

ORDER_REFUNDED_SERVICE_OFF = """
⛔️ سرویس شما با شناسه {email} غیرفعال شد.
"""

REFERRAL_BONUS_DESCRIPTION = """
🎁 هدیه دعوت از کاربر {full_name} برای پیوستن به جمع ما.

✳️ کافیه ما رو به دوستان بیشتری معرفی کنی تا هدیه های بیشتری دریافت کنی!
"""

REFERRAL_ORDER_BONUS_DESCRIPTION = """
🎁 هدیه شما: {percent} درصد از مبلغ خرید {full_name}

✳️ دوستان بیشتری دعوت کنید تا هدیه‌های بیشتری بگیرید!
"""

REFERRAL_INVITER_REWARD_DESCRIPTION = """
🎁 هدیه شما برای دعوت از {full_name}

✳️ دوستان بیشتری دعوت کنید تا هدیه‌های بیشتری بگیرید!
"""

REFERRAL_FRIEND_BONUS_DESCRIPTION = """
🎁 هدیه خوش‌آمدگویی شما برای ورود با دعوت {full_name}
"""

PAYMENT_METHODS = {
    PaymentMethod.money_order.value: "کارت به کارت",
    PaymentMethod.online.value: "آنلاین",
    PaymentMethod.cryptocurrencies.value: "ارز دیجیتال",
}

TRANSACTION_DEPOSIT_NOTIFICATION = """
➕ <code>{amount}</code> تومان به موجودی حساب شما اضافه شد.
{description}"""

TRANSACTION_WITHDRAW_NOTIFICATION = """
➖ برداشت از موجودی حساب: <code>{amount}</code> تومان
{description}"""

ORDER_PAID_NOTIFICATION = """
✅ سفارش {title} با شناسه <code>{id}</code> پرداخت شد.

➖ برداشت از موجودی حساب: <code>{amount}</code> تومان
💰 موجودی حساب: <code>{balance}</code> تومان
"""

ORDER_COMPLETE_NOTIFICATION = """
✅ سفارش {title} با شناسه <code>{id}</code> انجام شد.
"""

ORDER_COMPLETE_WITH_LINK_NOTIFICATION = """
✅ سفارش {title} با شناسه <code>{id}</code> انجام شد.

🔗 لینک اشتراک:
<code>{link}</code>

📅 تاریخ پایان: {expired_at}
"""

ORDER_COMPLETE_QR_BUTTON = "🔳 دریافت کد QR"
ORDER_COMPLETE_GUIDE_BUTTON = "📚 راهنمای اتصال"
ORDER_COMPLETE_DETAIL_BUTTON = "📋 جزئیات سرویس"
RENEW_SERVICE_BUTTON = "🛍 تمدید یا رزرو بسته"

EXTENDED_DATA = "{gb} گیگابایت حجم"
EXTENDED_DAYS = "{days} روز اعتبار"

USER_NOTIFICATION_ACCOUNT_EXTENDED = """
✅ به سرویس شما با شناسه {id}، {added} اضافه شد.

<a href="https://t.me/{admin_id}">💬 ارتباط با پشتیبانی</a>
"""

ORDER_WAITING_CAPACITY_NOTIFICATION = """
✅ سفارش {title} با شناسه <code>{id}</code> پرداخت شد.

⏳ در حال حاضر ظرفیت سرورها تکمیل است. سفارش شما در صف می‌ماند و به‌محض آزاد شدن ظرفیت، خودکار انجام می‌شود و نیازی به پرداخت دوباره نیست.

<a href="https://t.me/{admin_id}">💬 ارتباط با پشتیبانی</a>
"""

ORDER_WAITING_CAPACITY_ADMIN = """
⚠️ ظرفیت همه سرورهای سرویس {title} پر است و سفارش پرداخت‌شده <code>{id}</code> در انتظار ظرفیت مانده است.
"""

USER_NOTIFICATION_ACCOUNT_EXPIRED_RESERVE = """
⏳ مدت سرویس {service_title} شما با شناسه {id} به دلیل {due} به پایان رسید.

بسته رزرو شما در حال فعال‌سازی است و به‌زودی سرویس شما دوباره فعال می‌شود. نیازی به خرید دوباره نیست.
"""

EXPIRE_TIME_LAST_DAY_NOTIFICATION = """
⏰ کمتر از یک روز تا پایان اعتبار سرویس {service_title} شما با شناسه {account_email} باقی مانده است.

برای اینکه سرویس شما قطع نشود، می‌توانید از <b>🛍 خرید سرویس</b> یک بسته رزرو بخرید. اگر موجودی کافی ندارید، ابتدا از <b>💰 افزایش موجودی</b> حساب خود را شارژ کنید.
"""

# a service that ended with automatic renewal on: the first text and one of the others
AUTO_RENEW_ENDED = (
    "⏳ سرویس {service_title} شما با شناسه {id} به دلیل {due} به پایان رسید.\n\n"
)
AUTO_RENEW_DONE = "🔁 بسته {plan} به‌طور خودکار از موجودی شما خریده شد. سرویس شما تا چند دقیقه دیگر با همان لینک دوباره فعال می‌شود."
AUTO_RENEW_LOW = "🔁 تمدید خودکار انجام نشد، چون موجودی شما برای بسته {plan} کافی نیست.\n\n💰 مبلغ موردنیاز برای افزایش موجودی: <b>{missing} تومان</b>\n\nبعد از افزایش موجودی، دکمه تمدید برای شما فرستاده می‌شود.\n\n⚠️ سرویس‌های خاموش پس از مدتی برای همیشه حذف می‌شوند، پس لطفاً زودتر اقدام کنید."
AUTO_RENEW_PRICE_UP = "🔁 تمدید خودکار انجام نشد و خاموش شد، چون قیمت بسته {plan} از {accepted} به <b>{price} تومان</b> تغییر کرده است.\n\nاگر با قیمت جدید موافقید، سرویس را با دکمه زیر تمدید کنید."
AUTO_RENEW_NOT_SOLD = "🔁 تمدید خودکار انجام نشد و خاموش شد، چون بسته {plan} دیگر فروخته نمی‌شود.\n\nلطفاً با دکمه زیر بسته دیگری انتخاب کنید."
AUTO_RENEW_TOO_SOON = "🔁 این بسته کمتر از یک روز پیش شروع شده بود، بنابراین بدون تأیید شما دوباره خریده نشد.\n\nاگر می‌خواهید سرویس ادامه پیدا کند، آن را با دکمه زیر تمدید کنید."

# the reminders before a service ends, with automatic renewal on: a lead and one of the others
AUTO_RENEW_LEAD_DAYS = "⏰ کمتر از {days} روز تا پایان اعتبار سرویس {service_title} شما با شناسه {account_email} باقی مانده است.\n\n"
AUTO_RENEW_LEAD_DATA = "📊 شما بیش از {percent} درصد از حجم سرویس {service_title} با شناسه {account_email} را مصرف کرده‌اید.\n\n"
AUTO_RENEW_WILL = "🔁 تمدید خودکار روشن است. وقتی سرویس تمام شود، بسته {plan} به مبلغ <b>{price} تومان</b> از موجودی شما خریده می‌شود، اگر موجودی شما در آن زمان کافی باشد."
AUTO_RENEW_WILL_LOW = "🔁 تمدید خودکار روشن است، اما موجودی شما برای بسته {plan} کافی نیست. برای اینکه سرویس قطع نشود، <b>{missing} تومان</b> به موجودی خود اضافه کنید."
AUTO_RENEW_WILL_PRICE = "🔁 قیمت بسته {plan} از {accepted} به <b>{price} تومان</b> تغییر کرده است. تا قیمت جدید را تأیید نکنید، تمدید خودکار انجام نمی‌شود."
AUTO_RENEW_WILL_NOT = "🔁 بسته {plan} دیگر فروخته نمی‌شود، بنابراین تمدید خودکار انجام نمی‌شود. لطفاً بسته دیگری انتخاب کنید."
BTN_AUTO_RENEW = "🔁 تمدید خودکار"

# turning it on and off in the bot
AUTO_RENEW_BUTTON = "🔁 تمدید خودکار: {state}"  # روشن / خاموش
AUTO_RENEW_ASK = "🔁 <b>تمدید خودکار</b>\n\nسرویس: {service_title}\nبسته: <b>{plan}</b>\nمبلغ: <b>{price} تومان</b>\n\nوقتی زمان یا حجم سرویس به پایان برسد، همین بسته از موجودی شما خریده می‌شود. تا آن زمان مبلغی کم نمی‌شود.\n\nاگر قیمت بیشتر شود یا موجودی کافی نباشد، چیزی خریده نمی‌شود و از شما می‌پرسیم. هر زمان بخواهید می‌توانید آن را خاموش کنید."
AUTO_RENEW_ON = "🔁 <b>تمدید خودکار روشن است.</b>\n\nسرویس: {service_title}\nبسته: <b>{plan}</b>\nمبلغ: <b>{price} تومان</b>\nموجودی حساب شما: {balance} تومان\n\nوقتی زمان یا حجم سرویس به پایان برسد، این بسته از موجودی شما خریده می‌شود."
AUTO_RENEW_OFF = "✅ تمدید خودکار این سرویس خاموش شد."
AUTO_RENEW_OFF_BY_OPERATOR = (
    "ℹ️ تمدید خودکار سرویس {service_title} شما توسط پشتیبانی خاموش شد."
)
AUTO_RENEW_PACKAGE_SMALLER = "ℹ️ بسته {plan} تغییر کرده است، بنابراین تمدید خودکار سرویس {service_title} شما خاموش شد.\n\nاگر بسته جدید را می‌خواهید، تمدید خودکار را در صفحه سرویس دوباره روشن کنید."
AUTO_RENEW_UNAVAILABLE = "تمدید خودکار برای این سرویس در دسترس نیست."
AUTO_RENEW_STAYS_ON = "\nℹ️ تمدید خودکار روشن می‌ماند و با پایان سرویس، بسته از موجودی شما خریده می‌شود. اگر نمی‌خواهید، آن را در صفحه سرویس خاموش کنید."
BTN_AUTO_RENEW_YES = "✅ روشن شود"
BTN_AUTO_RENEW_NO = "خاموش شود"

REMOVAL_WARNING_NOTIFICATION = """
⚠️ سرویس {service_title} شما با شناسه {account_email} غیرفعال است و به‌زودی، حداقل یک روز دیگر، برای همیشه حذف می‌شود.

برای نگه داشتن سرویس، از <b>🛍 خرید سرویس</b> آن را تمدید کنید. اگر موجودی کافی ندارید، ابتدا از <b>💰 افزایش موجودی</b> حساب خود را شارژ کنید.
"""
