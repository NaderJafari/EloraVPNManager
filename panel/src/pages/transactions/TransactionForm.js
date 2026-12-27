import { useState } from 'react';
import * as yup from 'yup';
import HttpService from 'components/httpService';
import { BalanceChange, reasonSchema } from 'pages/components/BalanceCorrection';
import { named } from 'pages/payments/PaymentForm';
import { CustomerField } from 'ui/CustomerField';
import { refreshAll } from 'ui/data';
import { NumberField, SelectField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { notify } from 'ui/kit';
import { FormPanel } from 'ui/Panel';
import { uuidGenerator } from 'utils';

const KINDS = [
  { id: 'CREDIT', name: m('Adjustment: add to the balance') },
  { id: 'DEBIT', name: m('Adjustment: take from the balance') },
  { id: 'BONUS', name: m('Bonus') }
];

export const signedAmount = ({ kind, amount }) =>
  (Number(amount) || 0) * (kind === 'DEBIT' ? -1 : 1);

const schema = yup.object({
  user_id: yup
    .number()
    .nullable()
    .required(m('Choose a customer.'))
    .min(1, m('Choose a customer.')),
  amount: yup
    .number()
    .typeError(m('Enter an amount.'))
    .integer(m('Enter a whole number.'))
    .moreThan(0, m('The amount must be above zero.'))
    .required(m('Enter an amount.')),
  reason: reasonSchema
});

/** Money added or taken by hand. `opposite` is a row to correct: its amount turned around. */
const TransactionForm = ({ customer, opposite, onClose }) => {
  const [user, setUser] = useState(customer || opposite?.user || null);
  // one per opened form: the server books a repeated click or retry only once
  const [requestId] = useState(uuidGenerator);

  const save = (values) =>
    HttpService()
      .post('transactions', {
        user_id: values.user_id,
        type: values.kind === 'BONUS' ? 'BONUS' : 'ADJUSTMENT',
        amount: signedAmount(values),
        reason: values.reason.trim(),
        request_id: requestId
      })
      .then(() => {
        notify(t('The balance is changed.'));
        refreshAll();
      });

  return (
    <FormPanel
      title={opposite ? t('Adjust') : t('New transaction')}
      note={
        opposite &&
        t('This is the opposite of the chosen row, already filled in. The old row stays.')
      }
      initial={{
        user_id: customer?.id || opposite?.user_id || null,
        kind: opposite?.amount > 0 ? 'DEBIT' : 'CREDIT',
        amount: opposite ? Math.abs(opposite.amount) : '',
        reason: ''
      }}
      schema={schema}
      save={save}
      onClose={onClose}
    >
      {({ values }) => (
        <>
          <CustomerField name="user_id" label={t('Customer')} required onPick={setUser} />
          <SelectField name="kind" label={t('Type')} required options={named(KINDS)} />
          <NumberField name="amount" label={t('Amount, Toman')} required />
          <TextField
            area
            name="reason"
            label={t('Reason')}
            hint={t('The customer sees it. 3 to 300 letters')}
            required
            maxLength={300}
          />
          {user && <BalanceChange balance={user.balance || 0} change={signedAmount(values)} />}
        </>
      )}
    </FormPanel>
  );
};

export default TransactionForm;
