import HttpService from 'components/httpService';
import BankField from 'pages/payments/BankField';
import { named } from 'pages/payments/PaymentForm';
import { METHODS } from 'pages/payments/rules';
import { refreshAll, useGet } from 'ui/data';
import { SelectField } from 'ui/fields';
import { dayOf, id as numberOf, listed, num, userName } from 'ui/format';
import { t } from 'ui/i18n';
import { Button, Failed, Loading, Note, notify, Sums, Two } from 'ui/kit';
import { FormPanel, Panel } from 'ui/Panel';

const Orders = ({ orders }) => (
  <table className="table">
    <thead>
      <tr>
        <th scope="col">{t('Order')}</th>
        <th scope="col" className="num">
          {t('Payment to record')}
        </th>
      </tr>
    </thead>
    <tbody>
      {orders.map((order) => (
        <tr key={order.order_id}>
          <td>
            <Two sub={dayOf(order.charged_at)}>
              {listed(numberOf(order.order_id), order.service_name || t('Custom plan'))}
            </Two>
          </td>
          <td className="num" data-label={t('Payment to record')}>
            <Two sub={order.amount < order.price && t('of {amount}', { amount: num(order.price) })}>
              {num(order.amount)}
            </Two>
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);

/** Records a payment for each unpaid order of a customer, on the day of the order. */
const SettleDebt = ({ user, onClose }) => {
  const title = t('Settle debt');
  const url = `users/${user.id}/settlement`;
  const { data, failed, reload } = useGet(url);
  const waiting = useGet('payments', { user_id: user.id, status: 'PENDING', limit: 1 }).data;
  if (!data)
    return (
      <Panel title={title} onClose={onClose}>
        {failed ? <Failed onRetry={reload} /> : <Loading />}
      </Panel>
    );

  const { debt, without_order: withoutOrder, orders } = data;
  const save = (values) =>
    HttpService()
      .post(url, {
        ...values,
        orders: orders.map(({ order_id, amount }) => ({ order_id, amount }))
      })
      .then(() => {
        notify(t('The debt is settled.'));
        refreshAll();
      })
      .catch((error) => {
        // the debt may be another one now: the reason stays, over the new amounts
        reload();
        throw error;
      });

  return (
    <FormPanel
      title={title}
      initial={{ payment_account_id: null, method: 'MONEY_ORDER' }}
      save={save}
      submit={t('Record the payments')}
      canSubmit={() => orders.length > 0}
      onClose={onClose}
    >
      <p>
        <bdi>{userName(user)}</bdi>
      </p>
      {orders.length > 0 ? (
        <>
          <Note>
            {t(
              'Use this only when the customer has really paid. Each payment gets the day of its order, so past months in the money report change.'
            )}
          </Note>
          {waiting?.total > 0 && (
            <Note red>
              {t(
                'A payment of this customer still waits for approval. If it is for this debt, approve it instead, or the money counts twice.'
              )}
            </Note>
          )}
          <Orders orders={orders} />
        </>
      ) : (
        <Note>{t('No unpaid order is behind this balance, so there is nothing to record.')}</Note>
      )}
      <Sums
        rows={[
          [t('Debt now'), num(debt)],
          [t('Payments to record'), num(debt - withoutOrder)],
          [t('Debt afterwards'), num(withoutOrder), true]
        ]}
      />
      {withoutOrder > 0 && (
        <Note>
          {t('{amount} Toman of the debt is not from an order, so it stays.', {
            amount: num(withoutOrder)
          })}
        </Note>
      )}
      {orders.length > 0 && (
        <>
          <BankField name="payment_account_id" label={t('Payment account')} empty={t('None')} />
          <SelectField name="method" label={t('Method')} options={named(METHODS)} />
        </>
      )}
    </FormPanel>
  );
};

/** The button for a customer in debt; nothing for the others. */
export const SettleButton = ({ user, onClick }) =>
  user.balance < 0 && <Button onClick={onClick}>{t('Settle debt')}</Button>;

export default SettleDebt;
