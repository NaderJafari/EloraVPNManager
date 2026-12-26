import { useState } from 'react';
import * as yup from 'yup';
import HttpService from 'components/httpService';
import CustomerContext, { useOrdersOf } from 'pages/components/CustomerContext';
import { getOrderNetAmount } from 'pages/components/user_info/customerStats';
import { canEditOrder } from 'pages/orders/rules';
import { refreshAll } from 'ui/data';
import { CheckField, DateField, NumberField, SelectField } from 'ui/fields';
import { num } from 'ui/format';
import { CustomerField } from 'ui/CustomerField';
import { unsure } from 'ui/errors';
import { m, t } from 'ui/i18n';
import { Button, Note, notify, statusText, Sums } from 'ui/kit';
import { FormPanel } from 'ui/Panel';
import { calculateDiscounts } from './add_edit/discountUtils';
import BankField from './BankField';
import { isConfirmed, METHODS, PAYMENT_STATUSES, waitsForApproval } from './rules';

const schema = yup.object({
  user_id: yup
    .number()
    .typeError(m('Choose a customer.'))
    .moreThan(0, m('Choose a customer.'))
    .required(m('Choose a customer.')),
  total: yup
    .number()
    .typeError(m('Enter an amount.'))
    .min(0, m('The amount cannot be negative.'))
    .required(m('Enter an amount.')),
  discount_percent: yup
    .number()
    .transform((value, typed) => (typed === '' ? 0 : value))
    .typeError(m('Write a number from 0 to 100.'))
    .min(0, m('Write a number from 0 to 100.'))
    .max(100, m('Write a number from 0 to 100.'))
});

export const named = (options) => options.map(({ id, name }) => ({ id, name: t(name) }));

/** The price of a payment or an order, step by step, as `calculateDiscounts` answers it. */
export const PriceSteps = ({ steps }) => (
  <Sums
    rows={[
      [t('Price'), num(steps.grossTotal)],
      steps.serviceDiscount > 0 && [t('Service discount'), num(-steps.serviceDiscount)],
      steps.fixedDiscount > 0 && [t('Fixed discount'), num(-steps.fixedDiscount)],
      steps.percentDiscountAmount > 0 && [
        t('Discount of {percent}%', { percent: steps.discountPercent }),
        num(-steps.percentDiscountAmount)
      ],
      [t('To pay'), num(steps.finalPayable), true]
    ]}
  />
);

const stepsOf = ({ total, discount_percent }) =>
  calculateDiscounts({ grossTotal: total, discountPercent: discount_percent });

/** Records a payment, or changes a pending one. `customer` is chosen already. */
const PaymentForm = ({ payment, customer, onClose }) => {
  const isEdit = Boolean(payment);
  const [user, setUser] = useState(payment?.user || customer || null);
  const orders = useOrdersOf(user?.id);
  const [openedAt] = useState(() => new Date().toISOString());

  const initial = isEdit
    ? {
        user_id: payment.user_id,
        order_id: payment.order_id,
        payment_account_id: payment.payment_account_id,
        paid_at: payment.paid_at,
        verify: payment.verify,
        total: payment.total,
        method: payment.method,
        status: payment.status
      }
    : {
        user_id: customer?.id || null,
        order_id: null,
        payment_account_id: null,
        paid_at: openedAt,
        verify: true,
        total: '',
        discount_percent: '',
        method: 'MONEY_ORDER',
        status: 'PAID'
      };

  const save = ({ discount_percent, ...values }) => {
    const body = {
      ...values,
      total: isEdit ? Number(values.total) : stepsOf({ ...values, discount_percent }).finalPayable
    };
    const request = isEdit
      ? HttpService().put(`payments/${payment.id}`, body)
      : HttpService()
          .post('payments', body)
          .catch(
            unsure(
              m(
                'No clear answer from the server. Check the list before you try again: it may be saved already.'
              )
            )
          );
    return request.then(() => {
      notify(isEdit ? t('Saved.') : t('The payment is recorded.'));
      refreshAll();
    });
  };

  return (
    <FormPanel
      title={isEdit ? t('Edit payment') : t('New payment')}
      note={
        isEdit &&
        t('Only a pending payment can be edited. Afterwards amount, date and status are locked.')
      }
      initial={initial}
      schema={schema}
      save={save}
      submit={isEdit ? t('Save') : t('Record payment')}
      onClose={onClose}
    >
      {({ values, setFieldValue }) => (
        <>
          <CustomerField
            name="user_id"
            label={t('User')}
            required
            disabled={isEdit}
            onPick={(picked) => {
              setUser(picked);
              setFieldValue('order_id', null);
            }}
          />
          {user && <CustomerContext user={user} orders={orders} />}
          <SelectField
            name="order_id"
            label={t('Linked order')}
            hint={t('Fills the amount')}
            empty={t('None')}
            options={(orders || []).map((order) => ({
              id: order.id,
              net: getOrderNetAmount({ ...order, refunded_amount: 0 }),
              name: `#${order.id}, ${order.service?.name || t('Custom plan')}, ${num(
                getOrderNetAmount({ ...order, refunded_amount: 0 })
              )}, ${statusText(order.status)}`
            }))}
            onEdit={(order) => order && setFieldValue('total', order.net)}
          />
          {canEditOrder(orders?.find(({ id }) => id === values.order_id)) && (
            <Note>
              {t(
                'This only adds to the balance; the order stays unpaid. To pay it, use Take payment on the order.'
              )}
            </Note>
          )}
          {isEdit && waitsForApproval(payment) && (
            <Note>
              {t('The customer submitted {amount} Toman in the bot. Check the receipt first.', {
                amount: num(payment.submitted_amount)
              })}{' '}
              <Button onClick={() => setFieldValue('total', payment.submitted_amount)}>
                {t('Use the amount sent')}
              </Button>
            </Note>
          )}
          <NumberField name="total" label={t('Amount, Toman')} required />
          {!isEdit && (
            <NumberField
              decimal
              name="discount_percent"
              label={t('Payment discount')}
              hint={t('0 to 100 %')}
            />
          )}
          <BankField name="payment_account_id" label={t('Payment account')} empty={t('None')} />
          <DateField time name="paid_at" label={t('Paid date')} />
          <SelectField name="method" label={t('Method')} required options={named(METHODS)} />
          <SelectField
            name="status"
            label={t('Payment status')}
            required
            options={named(PAYMENT_STATUSES)}
          />
          <CheckField
            name="verify"
            label={
              // on by default for a bot top-up: it counts only once the payment is approved
              isEdit && payment.verify && !isConfirmed(payment)
                ? t('Mark verified when saved as Paid')
                : t('Verified')
            }
          />
          {!isEdit && <PriceSteps steps={stepsOf(values)} />}
        </>
      )}
    </FormPanel>
  );
};

export default PaymentForm;
