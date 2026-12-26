import { useState } from 'react';
import { saveAutoMessage } from 'services/autoMessageService';
import { refreshAll, useGet } from 'ui/data';
import { Confirm } from 'ui/Dialog';
import { errorText, serverText } from 'ui/errors';
import { num } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Button, Note, notify, OnOff } from 'ui/kit';
import { Loaded } from 'ui/Record';
import { confirmText, KINDS, notSending, percent, summary } from './autoMessageFormat';
import EditForm from './EditForm';

const PERIODS = [
  { id: 'last_30_days', name: m('Last 30 days') },
  { id: 'all_time', name: m('All time') }
];

const COLUMNS = [
  [m('Sent'), ({ sent }) => num(sent)],
  [
    m('Used'),
    ({ sent, used }) => t('{n} ({percent}%)', { n: num(used), percent: percent(used, sent) })
  ],
  [m('Sales (Toman)'), ({ sales }) => num(sales)],
  [m('Cost (Toman)'), ({ cost }) => num(cost)]
];

const settingsOf = (card, enabled) => ({
  enabled,
  offer_id: card.offer_id,
  days: card.days,
  repeat_days: card.repeat_days,
  daily_limit: card.daily_limit,
  message: card.message
});

const Card = ({ card }) => {
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const title = t(KINDS[card.kind].title);
  const warning = notSending(card);

  // the state on the screen only follows the server: a refusal leaves it as it was
  const save = (enabled) => {
    setBusy(true);
    setError('');
    return saveAutoMessage(card.kind, settingsOf(card, enabled))
      .then(() => {
        notify(enabled ? t('Switched on.') : t('Switched off.'));
        refreshAll();
      })
      .catch((failed) => setError(errorText(failed)))
      .finally(() => setBusy(false));
  };

  return (
    <section className="section" aria-label={title}>
      <div className="top">
        <div>
          <h2>{title}</h2>
          <OnOff on={card.enabled} />
        </div>
        <div className="actions">
          {card.enabled ? (
            <Button busy={busy} onClick={() => save(false)}>
              {t('Switch off')}
            </Button>
          ) : (
            <Button kind="pri" busy={busy} onClick={() => setOpen('on')}>
              {t('Switch on')}
            </Button>
          )}
          <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
        </div>
      </div>
      <p>{summary(card)}</p>
      <p className="counts">
        <span>
          {t('Offer')}: {card.offer_name ? <bdi>{card.offer_name}</bdi> : t('None')}
        </span>
        <span>{t('At most {n} a day', { n: num(card.daily_limit) })}</span>
        <span>
          {t('Match now')}: <b>{num(card.matching)}</b>
        </span>
      </p>
      {warning && <Note red>{warning}</Note>}
      {!card.enabled && card.blocked_reason && (
        <p className="bad">{serverText(card.blocked_reason)}</p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {card.offer_id !== null && !card.offer_has_end && (
        <p className="muted small">
          {t('This offer gives codes no end. Consider an end date or a validity in days.')}
        </p>
      )}
      <div className="scroll">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{t('Results')}</th>
              {COLUMNS.map(([head]) => (
                <th key={head} className="num" scope="col">
                  {t(head)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERIODS.map(({ id, name }) => (
              <tr key={id}>
                <td>{t(name)}</td>
                {COLUMNS.map(([head, cell]) => (
                  <td key={head} className="num" data-label={t(head)}>
                    {cell(card.results[id])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {card.kind === 'renew_early' && (
        <p className="muted small">
          {t('Some of these customers would have renewed without a discount.')}
        </p>
      )}
      {open === 'edit' && <EditForm card={card} onClose={() => setOpen(null)} />}
      {open === 'on' && (
        <Confirm
          title={t('Switch on “{name}”?', { name: title })}
          ok={t('Switch on')}
          run={() => save(true)}
          onClose={() => setOpen(null)}
        >
          {confirmText(card.matching, card.daily_limit, card.offer_has_customer_rules)}
        </Confirm>
      )}
    </section>
  );
};

const AutoMessages = () => {
  const state = useGet('auto-messages');
  return (
    <div className="ui">
      <h1>{t('Auto Messages')}</h1>
      <Loaded state={state}>
        {({ messages, jobs_enabled: isWorking }) => (
          <>
            {!isWorking && (
              <Note red>
                {t(
                  'The notification jobs are switched off on the server, so no automatic message is sent.'
                )}
              </Note>
            )}
            {messages.map((card) => (
              <Card key={card.kind} card={card} />
            ))}
          </>
        )}
      </Loaded>
    </div>
  );
};

export default AutoMessages;
