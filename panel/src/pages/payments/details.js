import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Formik } from 'formik';
import HttpService from 'components/httpService';
import { ReversePayment } from 'pages/components/BalanceCorrection';
import { transactionRow } from 'pages/transactions/list';
import { Confirm } from 'ui/Dialog';
import { refreshAll, useGet } from 'ui/data';
import { errorText } from 'ui/errors';
import { NumberField } from 'ui/fields';
import { id as numberOf, listed, num, when } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { Amount, Button, Facts, Name, Note, notify, Row, Status, statusText } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import { amountOf, Verified } from './list';
import PaymentForm from './PaymentForm';
import {
  decision,
  isConfirmed,
  methodName,
  sameAmount,
  topupBonus,
  waitsForApproval
} from './rules';

/** The decision about a payment that waits: the amount that arrived, then Approve. */
const Approve = ({ payment, balance, onReject, onEdit }) => {
  const fromBot = waitsForApproval(payment);
  const approve = ({ amount }, { setFieldError }) =>
    HttpService()
      .put(`payments/${payment.id}`, decision(payment, 'PAID', Number(amount)))
      .then(() => {
        notify(t('Approved {amount} Toman.', { amount: num(amount) }));
        refreshAll();
      })
      .catch((error) => setFieldError('amount', errorText(error)));

  return (
    <Formik
      // a bot top-up is never guessed from what the customer typed
      initialValues={{ amount: fromBot ? '' : payment.total || '' }}
      validate={({ amount }) => (amount > 0 ? {} : { amount: m('Enter the amount that arrived.') })}
      onSubmit={approve}
    >
      {({ values: { amount }, setFieldValue, submitForm, isSubmitting }) => {
        const bonus = fromBot ? topupBonus(amount, payment.payment_account) : 0;
        return (
          <>
            {fromBot && (
              <Note>
                {t('Check that the money arrived. The receipt picture is in the payment bot.')}
              </Note>
            )}
            <NumberField name="amount" label={t('Amount that arrived')} />
            {amount > 0 && balance !== undefined && (
              <p>
                {bonus
                  ? t('Balance goes from {now} to {after}, with a bonus of {bonus}.', {
                      now: num(balance),
                      after: num(balance + amount + bonus),
                      bonus: num(bonus)
                    })
                  : t('Balance goes from {now} to {after}.', {
                      now: num(balance),
                      after: num(balance + amount)
                    })}
              </p>
            )}
            <div className="actions">
              <Button kind="pri" busy={isSubmitting} onClick={submitForm}>
                {t('Approve')}
              </Button>
              {fromBot && (
                <Button onClick={() => setFieldValue('amount', payment.submitted_amount)}>
                  {t('Use the amount sent')}
                </Button>
              )}
              <Button kind="del" onClick={onReject}>
                {t('Reject')}
              </Button>
              <Button onClick={onEdit}>{t('Edit')}</Button>
            </div>
          </>
        );
      }}
    </Formik>
  );
};

const Details = ({ payment }) => {
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const url = `payments/${payment.id}`;
  const { user, order } = payment;
  const isPending = payment.status === 'PENDING';
  const fromBot = payment.submitted_amount > 0;

  const transactions = useGet('transactions', { payment_id: payment.id });
  const others = useGet(isPending ? 'payments' : null, {
    user_id: payment.user_id,
    sort: '-created',
    limit: 50
  });
  const twin = sameAmount(payment, others.data?.payments || []);

  const verify = (value) =>
    HttpService()
      .patch(`${url}/verify`, { verify: value })
      .then(({ data }) => {
        // the server keeps the first name, which may be another admin's
        notify(
          value
            ? t('Verified by {name}.', { name: data.verified_by })
            : t('The verification is removed.')
        );
        refreshAll();
      });

  const reject = () =>
    HttpService()
      .put(url, decision(payment, 'CANCELED'))
      .then(() => {
        notify(t('The payment is rejected.'));
        refreshAll();
      });

  return (
    <>
      <Record
        title={t('Payment {id}', { id: numberOf(payment.id) })}
        sub={<Status value={payment.status} />}
        big={
          <>
            {num(amountOf(payment))} <span className="unit">{t('Toman')}</span>
          </>
        }
        body={
          <>
            <p>
              {listed(
                payment.payment_account?.bank_name || t('No payment account'),
                payment.payment_account?.card_number && ltr(payment.payment_account.card_number),
                when(payment.paid_at)
              )}
            </p>
            {twin && (
              <Note red>
                <strong>{t('Same amount again.')}</strong>{' '}
                {t('This customer also sent {amount} on {time} ({id}, {status}).', {
                  amount: num(amountOf(twin)),
                  time: when(twin.created_at),
                  id: numberOf(twin.id),
                  status: statusText(twin.status)
                })}
              </Note>
            )}
            {isPending && (
              <Approve
                key={payment.modified_at}
                payment={payment}
                balance={user?.balance}
                onReject={() => setOpen('reject')}
                onEdit={() => setOpen('edit')}
              />
            )}
          </>
        }
        actions={
          <>
            {!(payment.verify && payment.verified_by) && (
              <Button onClick={() => setOpen('verify')}>{t('Mark verified')}</Button>
            )}
            {isConfirmed(payment) && (
              <Button onClick={() => setOpen('unverify')}>{t('Remove verification')}</Button>
            )}
            {payment.status === 'PAID' && (
              <Button kind="del" onClick={() => setOpen('reverse')}>
                {t('Reverse payment')}
              </Button>
            )}
          </>
        }
        sections={[
          [
            t('Linked|section'),
            <div key="linked">
              {user && (
                <Row
                  to={`/users/${user.id}`}
                  title={<Name user={user} />}
                  right={<Amount value={user.balance} />}
                  subRight={t('Balance')}
                />
              )}
              {payment.order_id && (
                <Row
                  to={`/orders/${payment.order_id}`}
                  title={t('Order {id}', { id: numberOf(payment.order_id) })}
                  sub={order?.service?.name}
                  right={order && num(order.total - (order.total_discount_amount || 0))}
                  subRight={order && <Status value={order.status} />}
                />
              )}
            </div>
          ],
          [
            t('Transactions'),
            <Loaded key="transactions" state={transactions}>
              {(data) =>
                data.transactions.length ? (
                  data.transactions.map((row) => <Row key={row.id} {...transactionRow(row)} />)
                ) : (
                  <p className="muted">{t('No money has moved.')}</p>
                )
              }
            </Loaded>
          ],
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('Method'), t(methodName(payment.method))],
                [
                  t('Submitted by the customer'),
                  fromBot ? num(payment.submitted_amount) : t('Recorded by hand')
                ],
                [t('Verified by'), <Verified key="verified" payment={payment} />],
                [t('Reviewed by'), payment.reviewed_by || t('Nobody yet')],
                [t('Created'), when(payment.created_at)],
                [t('Changed'), when(payment.modified_at)]
              ]}
            />
          ]
        ]}
      />
      {open === 'edit' && <PaymentForm payment={payment} onClose={close} />}
      {open === 'reverse' && <ReversePayment id={payment.id} onClose={close} />}
      {open === 'verify' && (
        <Confirm
          title={t('Mark verified')}
          ok={t('Mark verified')}
          run={() => verify(true)}
          onClose={close}
        >
          {t('You confirm that this money arrived in the bank account. Your name is saved.')}
        </Confirm>
      )}
      {open === 'unverify' && (
        <Confirm
          title={t('Remove verification')}
          ok={t('Remove verification')}
          run={() => verify(false)}
          onClose={close}
        >
          {t('The payment stays paid, but nobody confirms the money any more.')}
        </Confirm>
      )}
      {open === 'reject' && (
        <Confirm
          title={fromBot ? t('Reject this top-up') : t('Reject this payment')}
          ok={fromBot ? t('Reject top-up') : t('Reject payment')}
          bad
          run={reject}
          onClose={close}
        >
          {fromBot
            ? t(
                'The customer gets a message without a reason. To give one, reject it in the payment bot.'
              )
            : t('The payment becomes canceled and cannot be changed any more.')}
        </Confirm>
      )}
    </>
  );
};

const Payment = () => {
  const { id } = useParams();
  const payment = useGet(`payments/${id}`);
  useTitle(t('Payment {id}', { id: numberOf(id) }));
  return (
    <div className="ui">
      <Loaded state={payment} missing={t('This payment does not exist')} back="/payments">
        {(data) => <Details key={data.id} payment={data} />}
      </Loaded>
    </div>
  );
};

export default Payment;
