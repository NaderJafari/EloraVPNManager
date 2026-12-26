import { useState } from 'react';
import * as yup from 'yup';
import HttpService from 'components/httpService';
import { BalanceChange, reasonSchema, RecentChanges } from 'pages/components/BalanceCorrection';
import BankField from 'pages/payments/BankField';
import { named } from 'pages/payments/PaymentForm';
import { METHODS } from 'pages/payments/rules';
import { refreshAll, useGet } from 'ui/data';
import { CheckField, DateField, NumberField, SelectField, TextField } from 'ui/fields';
import { id as numberOf, num, usage } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Failed, Loading, Note, notify, Sums } from 'ui/kit';
import { FormPanel, Panel } from 'ui/Panel';
import { uuidGenerator } from 'utils';

const post = (order, action, body, done) =>
  HttpService()
    .post(`orders/${order.id}/${action}`, body)
    .then(() => {
      notify(done);
      refreshAll();
    });

/** Shows the form once what it needs has arrived. The first answer stays: the form is built on it. */
const Preview = ({ url, title, onClose, children }) => {
  const state = useGet(url);
  const [first, setFirst] = useState(null);
  if (!first && state.data) setFirst(state.data);
  if (first) return children(first);
  return (
    <Panel title={title} onClose={onClose}>
      {state.failed ? <Failed onRetry={state.reload} /> : <Loading />}
    </Panel>
  );
};

const amountField = yup
  .number()
  .typeError(m('Enter an amount.'))
  .integer(m('Enter a whole number.'))
  .required(m('Enter an amount.'));

export const TakePayment = ({ order, onClose }) => {
  const title = t('Take payment');
  const [openedAt] = useState(() => new Date().toISOString());
  return (
    <Preview url={`orders/${order.id}/pay-preview`} title={title} onClose={onClose}>
      {({ price, balance, missing }) => {
        const leavesDebt = ({ amount }) => price > 0 && balance + (Number(amount) || 0) - price < 0;
        return (
          <FormPanel
            title={title}
            initial={{
              amount: missing,
              payment_account_id: null,
              method: 'MONEY_ORDER',
              paid_at: openedAt,
              is_debt: false
            }}
            schema={yup.object({
              amount: amountField.min(0, m('The amount cannot be negative.'))
            })}
            save={(values) =>
              post(
                order,
                'pay',
                {
                  ...values,
                  amount: Number(values.amount),
                  price,
                  is_debt: leavesDebt(values) && values.is_debt
                },
                t('The order is paid.')
              )
            }
            submit={t('Mark as paid')}
            canSubmit={(values) => !leavesDebt(values) || values.is_debt}
            onClose={onClose}
          >
            {({ values }) => (
              <>
                <Sums rows={[[t('Price of the order'), num(price), true]]} />
                <NumberField
                  name="amount"
                  label={t('Received from the customer now')}
                  hint={t('0 pays from the balance only')}
                />
                {values.amount > 0 && (
                  <>
                    <BankField
                      name="payment_account_id"
                      label={t('Payment account')}
                      empty={t('None')}
                    />
                    <SelectField name="method" label={t('Method')} options={named(METHODS)} />
                    <DateField time name="paid_at" label={t('Paid date')} />
                  </>
                )}
                <BalanceChange balance={balance} change={(Number(values.amount) || 0) - price} />
                {leavesDebt(values) && <CheckField name="is_debt" label={t('Allow this debt')} />}
              </>
            )}
          </FormPanel>
        );
      }}
    </Preview>
  );
};

const refundedService = ({ account_email: email, turns_off: turnsOff }) => {
  if (turnsOff)
    return t(
      'The service {email} will be turned off, also after a part refund. To give money back and keep it on, use an adjustment on the Transactions page.',
      { email }
    );
  if (email)
    return t('The service {email} stays as it is: it is off, or a later order runs on it.', {
      email
    });
  return t('No service of this customer is linked to this order, so none is turned off.');
};

export const RefundOrder = ({ order, onClose }) => {
  const title = t('Refund order');
  // one id per opened form: a repeated click or retry refunds once
  const [requestId] = useState(uuidGenerator);
  return (
    <Preview url={`orders/${order.id}/refund-preview`} title={title} onClose={onClose}>
      {(data) => (
        <FormPanel
          title={title}
          initial={{ amount: data.change, reason: '' }}
          schema={yup.object({
            amount: amountField
              .moreThan(0, m('The amount must be above zero.'))
              .max(data.change, m('That is more than can be refunded.')),
            reason: reasonSchema
          })}
          save={({ amount, reason }) =>
            post(
              order,
              'refund',
              { amount: Number(amount), reason: reason.trim(), request_id: requestId },
              t('The order is refunded.')
            )
          }
          submit={t('Refund this order')}
          bad
          onClose={onClose}
        >
          {({ values }) => (
            <>
              <NumberField
                name="amount"
                label={t('Amount to refund')}
                hint={t('At most {amount}', { amount: num(data.change) })}
                required
              />
              <BalanceChange balance={data.balance} change={Number(values.amount) || 0} />
              <Note red={data.turns_off}>
                {refundedService(data)}
                {data.starts_order_id &&
                  ` ${t('The reserved order {id} then starts on it.', {
                    id: numberOf(data.starts_order_id)
                  })}`}
              </Note>
              <RecentChanges rows={data.recent_adjustments} />
              <TextField
                area
                name="reason"
                label={t('Reason')}
                hint={t('The customer sees it. 3 to 300 letters')}
                required
                maxLength={300}
              />
            </>
          )}
        </FormPanel>
      )}
    </Preview>
  );
};

export const accountOption = (account) => ({
  id: account.id,
  name: [`#${account.id}`, account.email, account.service_title, usage(account)]
    .filter(Boolean)
    .join(', ')
});

export const CompleteOrder = ({ order, onClose }) => {
  const title = t('Complete by hand');
  return (
    <Preview url={`users/${order.user_id}`} title={title} onClose={onClose}>
      {(user) => (
        <FormPanel
          title={title}
          note={t(
            'Paid orders are normally delivered automatically. Use this only when you already gave the service yourself: it does not create or renew anything.'
          )}
          initial={{ account_id: order.account_id || null }}
          schema={yup.object({
            account_id: yup
              .number()
              .nullable()
              .required(m('Choose the account that was given to the customer'))
          })}
          save={(values) => post(order, 'complete', values, t('The order is completed.'))}
          submit={t('Mark as completed')}
          canSubmit={({ account_id: account }) => Boolean(account)}
          onClose={onClose}
        >
          <SelectField
            name="account_id"
            label={t('Account given to the customer')}
            required
            empty={t('Choose an account')}
            options={(user.accounts || []).map(accountOption)}
          />
        </FormPanel>
      )}
    </Preview>
  );
};
