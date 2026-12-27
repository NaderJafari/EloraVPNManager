import { useState } from 'react';
import { Form, Formik } from 'formik';
import { Link, useNavigate } from 'react-router-dom';
import HttpService from 'components/httpService';
import useMe from 'hooks/useMe';
import { refreshAll, useGet } from 'ui/data';
import { m, t } from 'ui/i18n';
import { unsure } from 'ui/errors';
import { Button, Failed, Loading, Note, notify } from 'ui/kit';
import { useTitle } from 'ui/title';
import { daysValid, needsDays } from '../campaignFormat';
import { Audience, audienceOf } from '../new/Audience';
import Preview from '../new/Preview';
import SendConfirm from '../new/SendConfirm';
import { SendTest } from '../new/SendTest';
import { sampleInviteLink, sampleShareUrl } from './inviteFormat';

const START = { segment: 'active', segment_days: 7 };

const InviteForm = ({ settings, botName }) => {
  const navigate = useNavigate();
  const isOwner = useMe().role === 'owner';
  const [sending, setSending] = useState(null);

  const link = sampleInviteLink(botName);
  const message = settings.invite_message.split('{invite_link}').join(link);
  // the same share link each customer gets, with a sample link
  const keyboard = [
    [{ text: settings.button_label, url: sampleShareUrl(link, settings.share_text) }]
  ];

  const send = () =>
    HttpService()
      .post('campaigns/invite', audienceOf(sending))
      .then(() => {
        notify(t('The invite campaign is started.'));
        navigate('/campaigns');
        refreshAll();
      })
      .catch(
        unsure(
          m(
            'No clear answer from the server. Check the list before you try again: it may be sent already.'
          )
        )
      );

  return (
    <>
      {!botName && (
        <Note red>
          {t('The bot name is missing, so invite links would not work.')}{' '}
          {isOwner && (
            <Link className="link" to="/settings?tab=telegram">
              {t('Open the Telegram settings')}
            </Link>
          )}
        </Note>
      )}
      <Formik initialValues={START} onSubmit={setSending}>
        {({ values }) => (
          <div className="write">
            <Form noValidate>
              <p>{t('Each customer gets their own invite link and a button to share it.')}</p>
              <Audience values={values} />
              <div className="actions">
                <Button
                  type="submit"
                  kind="pri"
                  disabled={
                    !botName || (needsDays(values.segment) && !daysValid(values.segment_days))
                  }
                >
                  {t('Send campaign')}
                </Button>
                <Button to="/campaigns">{t('Cancel')}</Button>
              </div>
            </Form>
            <aside>
              <h2>{t('Invite message')}</h2>
              <Preview message={message} rows={keyboard} withName />
              <p className="muted">
                {t(
                  'This is the saved invite message. Each customer sees their own link in place of the sample.'
                )}
              </p>
              {isOwner && (
                <p>
                  <Link className="link" to="/settings?tab=invite">
                    {t('Edit the message and the rewards')}
                  </Link>
                </p>
              )}
              <SendTest
                url="campaigns/test_send"
                body={{ message, keyboard, photo_url: null }}
                disabled={!botName}
              />
            </aside>
          </div>
        )}
      </Formik>
      {sending && <SendConfirm values={sending} send={send} onClose={() => setSending(null)} />}
    </>
  );
};

const InviteCampaign = () => {
  const text = useGet('campaigns/invite/text');
  const bot = useGet('campaigns/invite/bot');
  useTitle(t('Invite campaign'));
  const failed = [text, bot].filter((one) => one.failed && !one.data);
  return (
    <div className="ui">
      <h1>{t('Invite campaign')}</h1>
      {text.data && bot.data && (
        <InviteForm settings={text.data} botName={bot.data.bot_user_name} />
      )}
      {failed.length > 0 && <Failed onRetry={() => failed.forEach(({ reload }) => reload())} />}
      {!failed.length && !(text.data && bot.data) && <Loading />}
    </div>
  );
};

export default InviteCampaign;
