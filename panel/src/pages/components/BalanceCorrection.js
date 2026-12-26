import * as yup from 'yup';
import HttpService from 'components/httpService';
import { refreshAll, useGet } from 'ui/data';
import { TextField } from 'ui/fields';
import { dayOf, num, plus } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Amount, Failed, Loading, Note, notify, Sums } from 'ui/kit';
import { FormPanel, Panel } from 'ui/Panel';

export const reasonSchema = yup
  .string()
  .trim()
  .min(3, m('Write at least 3 letters.'))
  .max(300, m('Write at most 300 letters.'))
  .required(m('Write at least 3 letters.'));

export const BalanceChange = ({ balance, change }) => (
  <>
    <Sums
      rows={[
        [t('Balance now'), <Amount key="now" value={balance} />],
        [t('Change'), plus(change)],
        [t('Balance after'), <Amount key="after" value={balance + change} />, true]
      ]}
    />
    {balance + change < 0 && change < 0 && (
      <Note red>
        {t('The customer will owe {amount} Toman.', { amount: num(-balance - change) })}
      </Note>
    )}
  </>
);

/** Money already moved by hand, so the same amount is not returned twice. */
export const RecentChanges = ({ rows }) =>
  rows.length > 0 && (
    <Note>
      {t('Latest manual changes to this balance. Check that the same money is not returned twice:')}
      {rows.map((row) => (
        <p key={row.id}>
          {dayOf(row.created_at)}: {plus(row.amount)}, <bdi>{row.reason}</bdi>
        </p>
      ))}
    </Note>
  );

/** A cancel or a reversal: `<url>/<action>`, after showing what it changes. */
const Correction = ({ title, url, action, note, submit, done, onClose }) => {
  const preview = useGet(`${url}/${action}-preview`);
  if (!preview.data)
    return (
      <Panel title={title} onClose={onClose}>
        {preview.failed ? <Failed onRetry={preview.reload} /> : <Loading />}
      </Panel>
    );
  const { balance, change, recent_adjustments: recent } = preview.data;
  return (
    <FormPanel
      title={title}
      note={note}
      initial={{ reason: '' }}
      schema={yup.object({ reason: reasonSchema })}
      save={({ reason }) =>
        HttpService()
          .post(`${url}/${action}`, { reason: reason.trim() })
          .then(() => {
            notify(done);
            refreshAll();
          })
      }
      submit={submit}
      bad
      onClose={onClose}
    >
      <BalanceChange balance={balance} change={change} />
      <RecentChanges rows={recent} />
      <TextField
        area
        name="reason"
        label={t('Reason')}
        hint={t('The customer sees it. 3 to 300 letters')}
        required
        maxLength={300}
      />
    </FormPanel>
  );
};

export const CancelOrder = ({ id, onClose }) => (
  <Correction
    title={t('Cancel order')}
    url={`orders/${id}`}
    action="cancel"
    submit={t('Cancel this order')}
    done={t('The order is canceled.')}
    onClose={onClose}
  />
);

export const ReversePayment = ({ id, onClose }) => (
  <Correction
    title={t('Reverse payment')}
    url={`payments/${id}`}
    action="reverse"
    note={t(
      'The payment and its bonus leave the balance. An order bought with it is not canceled.'
    )}
    submit={t('Reverse this payment')}
    done={t('The payment is reversed.')}
    onClose={onClose}
  />
);
