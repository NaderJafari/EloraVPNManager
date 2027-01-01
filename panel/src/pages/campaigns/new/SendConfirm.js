import { useCallback, useEffect, useState } from 'react';
import dayjs from 'dayjs';
import { Dialog } from 'ui/Dialog';
import { num } from 'ui/format';
import { t } from 'ui/i18n';
import { Button, Note, notifyError } from 'ui/kit';
import { parseServerTime } from 'utils';
import { deliveryEstimate, segmentLabel } from '../campaignFormat';
import { countAudience, LeftOut } from './Audience';

const OfferWarnings = ({ offer, people }) => {
  const left = offer.max_uses ? Math.max(0, offer.max_uses - (offer.uses || 0)) : null;
  return (
    <>
      {offer.starts_at && parseServerTime(offer.starts_at).isAfter(dayjs()) && (
        <Note red>
          {t('This offer has not started yet. Customers cannot use their code until it does.')}
        </Note>
      )}
      {left !== null && left < people && (
        <Note red>
          {t('The offer has {left} uses left for {n} recipients.', {
            left: num(left),
            n: num(people)
          })}
        </Note>
      )}
    </>
  );
};

/** Counts the people again before it sends, so the number is never an old one. */
const SendConfirm = ({ values, offer, send, onClose }) => {
  const [count, setCount] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setCount({});
    countAudience(values)
      .then(setCount)
      .catch(() => setCount({ failed: true }));
  }, [values]);
  useEffect(load, [load]);

  const { people, failed } = count;
  const confirm = () => {
    setBusy(true);
    send().catch((error) => {
      notifyError(error);
      setBusy(false);
    });
  };

  return (
    <Dialog title={t('Send campaign?')} onClose={() => !busy && onClose()}>
      <p>
        {t('Audience')}: {segmentLabel(values.segment, values.segment_days)}
      </p>
      <div role="status">
        {people === undefined && !failed && <p>{t('Counting…')}</p>}
        {failed && (
          <p>
            {t('Could not count')} <Button onClick={load}>{t('Retry')}</Button>
          </p>
        )}
        {people === 0 && <p>{t('No users match this audience. Pick another one.')}</p>}
        <LeftOut unreachable={count.unreachable} />
        {people > 0 && (
          <>
            {offer && <OfferWarnings offer={offer} people={people} />}
            <p>
              {t('{n} recipients, {time} to send.', {
                n: num(people),
                time: deliveryEstimate(people)
              })}
            </p>
            <p className="muted">
              {t(
                'Messages cannot be recalled once sent. You can cancel the ones still waiting from the page of the campaign.'
              )}
            </p>
          </>
        )}
      </div>
      <div className="actions">
        <Button kind="pri" busy={busy} disabled={!people} onClick={confirm}>
          {people > 0 ? t('Send to {n} people', { n: num(people) }) : t('Send')}
        </Button>
        <Button disabled={busy} onClick={onClose}>
          {t('Cancel')}
        </Button>
      </div>
    </Dialog>
  );
};

export default SendConfirm;
