import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import useMe from 'hooks/useMe';
import { createTelegramLink, removeTelegramLink } from 'services/adminService';
import { loadMe, setMe } from 'store/action/me';
import { Confirm } from 'ui/Dialog';
import { t } from 'ui/i18n';
import { Button, Note } from 'ui/kit';
import { AskPassword, TelegramLink } from 'ui/secrets';
import { parseServerTime } from 'utils';

const CHECK_EVERY_MS = 5000;

const Telegram = () => {
  const me = useMe();
  const linked = me.telegram_id;
  const dispatch = useDispatch();
  const [asking, setAsking] = useState(false);
  const [link, setLink] = useState(null);
  const [expired, setExpired] = useState(false);

  // The link is used in Telegram, so only the server knows when.
  useEffect(() => {
    if (!link) return undefined;
    if (linked) {
      setLink(null);
      return undefined;
    }
    const timer = setInterval(() => {
      if (parseServerTime(link.expires_at).valueOf() <= Date.now()) {
        setLink(null);
        setExpired(true);
      } else {
        dispatch(loadMe()).catch(() => {});
      }
    }, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [link, linked, dispatch]);

  if (linked)
    return (
      <>
        <p>
          {t('Linked to {name}', {
            name: me.telegram_username ? `@${me.telegram_username}` : `Telegram ID ${linked}`
          })}
        </p>
        <Button kind="del" onClick={() => setAsking(true)}>
          {t('Unlink Telegram')}
        </Button>
        {asking && (
          <Confirm
            title={t('Unlink your Telegram?')}
            ok={t('Unlink')}
            bad
            run={() => removeTelegramLink().then((saved) => dispatch(setMe(saved)))}
            onClose={() => setAsking(false)}
          >
            {t('The bot stops sending you alerts, and you can no longer approve anything in it.')}
          </Confirm>
        )}
      </>
    );
  if (!me.telegram_available)
    return (
      <Note>
        {t('The Telegram bot is not set up. An owner can do that in Settings, Telegram Bot.')}
      </Note>
    );
  if (link) return <TelegramLink link={link} paymentBotUrl={me.payment_bot_url} />;
  return (
    <>
      {expired && <Note red>{t('The link has expired. Create a new one.')}</Note>}
      <p>
        {t(
          'Link your Telegram to get alerts from the bot, and to approve payments and messages there.'
        )}
      </p>
      <Button kind="pri" onClick={() => setAsking(true)}>
        {t('Link Telegram')}
      </Button>
      {asking && (
        <AskPassword
          title={t('Link Telegram')}
          submit={t('Create link')}
          run={(password) =>
            createTelegramLink(password).then((created) => {
              setExpired(false);
              setLink(created);
            })
          }
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
};

export default Telegram;
