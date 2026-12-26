import { useState } from 'react';
import * as yup from 'yup';
import HttpService from 'components/httpService';
import CustomerContext, { useOrdersOf } from 'pages/components/CustomerContext';
import BankField from 'pages/payments/BankField';
import { named, PriceSteps } from 'pages/payments/PaymentForm';
import { METHODS, PAYMENT_STATUSES } from 'pages/payments/rules';
import { CustomerField } from 'ui/CustomerField';
import { refreshAll, useGet } from 'ui/data';
import { CheckField, DateField, NumberField, SelectField } from 'ui/fields';
import { days, gb, num } from 'ui/format';
import { unsure } from 'ui/errors';
import { m, t } from 'ui/i18n';
import { Amount, Button, Note, notify, Sums } from 'ui/kit';
import { FormPanel } from 'ui/Panel';
import { DurationField, ServiceField, SizeField } from 'ui/pickers';
import { convertByteToInt, convertToByte } from 'utils';
import { accountOption } from './actions';
import { ORDER_STATUSES } from './list';
import { discountToBalance, orderPrice, orderRequest, planValues, priceOf } from './rules';

const CUSTOM = {
  service_id: null,
  duration: 30,
  data_limit: 0,
  total: 0,
  total_discount_amount: 0,
  extra_discount: 0,
  discount_percent: 0
};

const EMPTY = {
  ...CUSTOM,
  user_id: null,
  account_id: null,
  ip_limit: 0,
  status: 'PAID',
  is_debt: false,
  payment_account_id: null,
  method: 'MONEY_ORDER',
  payment_status: 'PAID',
  verify: true
};

// an empty amount counts as zero, as it always did here
const amount = () =>
  yup
    .number()
    .transform((value, typed) => (typed === '' ? 0 : value))
    .typeError(m('Enter an amount.'))
    .min(0, m('The amount cannot be negative.'));

const schema = yup.object({
  user_id: yup.number().nullable().required(m('Choose a customer.')),
  service_id: yup
    .number()
    .nullable()
    // an order without a service is never delivered
    .when('status', {
      is: 'PAID',
      then: (field) => field.required(m('Choose a service: an order without one cannot be paid.'))
    }),
  total: amount(),
  data_limit: yup
    .number()
    .transform((value, typed) => (typed === '' ? 0 : value))
    .nullable()
    .typeError(m('Enter a number of GB.')),
  total_discount_amount: amount(),
  extra_discount: amount().test(
    'fits',
    m('The discount is larger than the price.'),
    (value, { parent }) => {
      const { grossTotal, serviceDiscount } = priceOf(parent);
      return (value || 0) <= grossTotal - serviceDiscount;
    }
  ),
  discount_percent: yup
    .number()
    .transform((value, typed) => (typed === '' ? 0 : value))
    .typeError(m('Write a number from 0 to 100.'))
    .min(0, m('Write a number from 0 to 100.'))
    .max(100, m('Write a number from 0 to 100.'))
});

const statuses = (...ids) => named(ids.map((id) => ORDER_STATUSES.find((item) => item.id === id)));

const PaymentFields = () => (
  <>
    <BankField name="payment_account_id" label={t('Payment account')} empty={t('None')} />
    <DateField time name="paid_at" label={t('Paid date')} />
    <SelectField name="method" label={t('Method')} options={named(METHODS)} />
    <SelectField
      name="payment_status"
      label={t('Payment status')}
      options={named(PAYMENT_STATUSES)}
    />
    <CheckField name="verify" label={t('Verified')} />
  </>
);

/** A new order (for `customer`, renewing `account`, with a payment), or a change of an unpaid one. */
const OrderForm = ({ order, customer, account, withPayment = false, onClose }) => {
  const isEdit = Boolean(order);
  const [user, setUser] = useState(customer || null);
  // the balance and the accounts of the customer of an existing order may have changed since
  const fresh = useGet(isEdit ? `users/${order.user_id}` : null);
  const who = isEdit ? fresh.data : user;
  const orders = useOrdersOf(isEdit ? order.user_id : user?.id);
  const balance = who?.balance || 0;
  const [openedAt] = useState(() => new Date().toISOString());

  const initial = isEdit
    ? {
        user_id: order.user_id,
        account_id: order.account_id,
        service_id: order.service_id,
        duration: order.duration,
        ip_limit: order.ip_limit,
        data_limit: order.service_id ? order.data_limit : convertByteToInt(order.data_limit || 0),
        total: order.total,
        total_discount_amount: order.total_discount_amount,
        status: order.status
      }
    : {
        ...EMPTY,
        user_id: customer?.id || null,
        account_id: account?.id || null,
        paid_at: openedAt,
        with_payment: withPayment
      };

  const send = (values) => {
    if (!isEdit)
      return HttpService()
        .post(...orderRequest(values, balance))
        .catch(
          unsure(
            m(
              'No clear answer from the server. Check the list before you try again: it may be saved already.'
            )
          )
        );
    return HttpService().put(`orders/${order.id}`, {
      status: values.status,
      account_id: values.account_id,
      service_id: values.service_id || null,
      duration: Number(values.duration) || 0,
      ip_limit: Number(values.ip_limit) || 0,
      total: Number(values.total) || 0,
      total_discount_amount: Number(values.total_discount_amount) || 0,
      data_limit: values.service_id ? values.data_limit : convertToByte(values.data_limit || 0)
    });
  };
  const save = (values) =>
    send(values).then(() => {
      notify(isEdit ? t('Saved.') : t('The order is created.'));
      refreshAll();
    });

  const title = withPayment ? t('New order with payment') : t('New order');
  return (
    <FormPanel
      title={isEdit ? t('Edit order') : title}
      note={
        isEdit &&
        t('Only an open or pending order can be edited. Saving takes no money: use Take payment.')
      }
      initial={initial}
      schema={schema}
      save={save}
      submit={isEdit ? t('Save') : t('Create order')}
      onClose={onClose}
    >
      {({ values, setValues, setFieldValue }) => {
        const setSome = (some) => setValues({ ...values, ...some });
        const steps = priceOf(
          // a saved order has one discount, whatever it was made of
          isEdit ? { total: values.total, extra_discount: values.total_discount_amount } : values
        );
        const { missing } = orderPrice(values, balance);
        const closing = discountToBalance(values, balance, isEdit);
        return (
          <>
            <CustomerField
              name="user_id"
              label={t('User')}
              required
              disabled={isEdit}
              onPick={(picked) => {
                setUser(picked);
                setFieldValue('account_id', null);
              }}
            />
            {who && <CustomerContext user={who} orders={orders} />}
            <ServiceField
              name="service_id"
              label={t('Service')}
              onPick={(service) =>
                setSome(
                  service ? { service_id: service.id, ...planValues(service, order) } : CUSTOM
                )
              }
            />
            {values.service_id ? (
              <p className="muted">
                {days(values.duration)},{' '}
                {values.data_limit
                  ? t('{size} GB', { size: gb(values.data_limit) })
                  : t('Unlimited')}
              </p>
            ) : (
              <>
                <NumberField name="total" label={t('Price, Toman')} />
                <DurationField name="duration" label={t('Days')} />
                <NumberField name="ip_limit" label={t('IP limit')} hint={t('0 is unlimited')} />
                <SizeField name="data_limit" label={t('Data, GB')} />
              </>
            )}
            {!isEdit && (
              <SelectField
                name="account_id"
                label={t('Account to renew')}
                hint={t('Choose an account to renew it, or to add a reserve while it is on.')}
                empty={t('New account')}
                options={(who?.accounts || []).map(accountOption)}
                disabled={!who}
              />
            )}
            {isEdit ? (
              <NumberField name="total_discount_amount" label={t('Discount, Toman')} />
            ) : (
              <>
                <NumberField name="extra_discount" label={t('Fixed discount')} />
                <NumberField
                  decimal
                  name="discount_percent"
                  label={t('Discount percent')}
                  hint={t('Of what is left after the fixed one')}
                />
              </>
            )}
            <SelectField
              name="status"
              label={t('Order status')}
              options={isEdit ? statuses('OPEN', 'PENDING') : statuses('PAID', 'OPEN', 'PENDING')}
            />
            {!isEdit && (
              <CheckField
                name="with_payment"
                label={t('Record a payment of this price now')}
                hint={
                  !values.with_payment &&
                  values.status === 'PAID' &&
                  t('The price is taken from the balance.')
                }
              />
            )}
            {values.with_payment && <PaymentFields />}
            <PriceSteps steps={steps} />
            {who && <Sums rows={[[t('Balance now'), <Amount key="now" value={balance} />]]} />}
            {who && missing > 0 && (isEdit || values.status === 'PAID') && (
              <Note red>
                {t('The balance is {amount} Toman short.', { amount: num(missing) })}
                <div className="actions">
                  {closing && (
                    <Button onClick={() => setSome({ ...closing, is_debt: false })}>
                      {t('Add it to the discount')}
                    </Button>
                  )}
                </div>
                {!isEdit && <CheckField name="is_debt" label={t('Allow this debt')} />}
              </Note>
            )}
          </>
        );
      }}
    </FormPanel>
  );
};

export default OrderForm;
