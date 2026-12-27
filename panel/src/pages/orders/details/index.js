import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { accountRow } from 'pages/accounts/rows';
import { CancelOrder } from 'pages/components/BalanceCorrection';
import { transactionRow } from 'pages/transactions/list';
import { methodName } from 'pages/payments/rules';
import { useGet } from 'ui/data';
import { days, gb, id as numberOf, listed, num, when } from 'ui/format';
import { t } from 'ui/i18n';
import { Amount, Button, Facts, Name, Note, Row, Status, Two } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import { CompleteOrder, RefundOrder, TakePayment } from '../actions';
import { finalPrice, planName } from '../list';
import OrderForm from '../OrderForm';
import {
  canCancelOrder,
  canCompleteOrder,
  canEditOrder,
  canPayOrder,
  canRefundOrder,
  priceOf,
  waitsAsReserve
} from '../rules';
import { orderHistory } from './history';

const FORMS = {
  pay: TakePayment,
  complete: CompleteOrder,
  refund: RefundOrder,
  edit: OrderForm
};

const Details = ({ details }) => {
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const { order, payments, transactions, code } = details;
  const { user, account } = order;
  const price = priceOf(order);
  const Form = FORMS[open];

  return (
    <>
      <Record
        title={t('Order {id}', { id: numberOf(order.id) })}
        sub={
          <>
            <Status value={order.status} /> {waitsAsReserve(order) && t('Reserve')}
          </>
        }
        big={
          <>
            {num(finalPrice(order))} <span className="unit">{t('Toman')}</span>
          </>
        }
        body={
          <>
            <p>
              <bdi>{planName(order)}</bdi>
            </p>
            <p className="muted">
              {listed(
                days(order.duration || 0),
                order.data_limit ? t('{size} GB', { size: gb(order.data_limit) }) : t('Unlimited')
              )}
            </p>
            {order.status === 'PAID' && !waitsAsReserve(order) && (
              <Note>
                {t(
                  'Paid orders are delivered automatically. If this one stays here, check the zones of its service.'
                )}
              </Note>
            )}
            {order.status === 'CANCELED' && order.cancel_reason && (
              <p>
                {t('Reason')}: <bdi>{order.cancel_reason}</bdi>
              </p>
            )}
          </>
        }
        actions={
          <>
            {canPayOrder(order) && (
              <Button kind="pri" onClick={() => setOpen('pay')}>
                {t('Take payment')}
              </Button>
            )}
            {canCompleteOrder(order) && (
              <Button onClick={() => setOpen('complete')}>{t('Complete by hand')}</Button>
            )}
            {canEditOrder(order) && <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>}
            {canRefundOrder(order) && (
              <Button kind="del" onClick={() => setOpen('refund')}>
                {t('Refund')}
              </Button>
            )}
            {canCancelOrder(order) && (
              <Button kind="del" onClick={() => setOpen('cancel')}>
                {t('Cancel order')}
              </Button>
            )}
          </>
        }
        sections={[
          [
            t('Linked|section'),
            <div key="linked">
              {user && (
                <>
                  <Row
                    to={`/users/${user.id}`}
                    title={<Name user={user} />}
                    right={<Amount value={user.balance} />}
                    subRight={t('Balance')}
                  />
                  <Row to={`/users/${user.id}/statement`} title={t('Statement')} />
                  <Row to={`/orders?user_id=${user.id}`} title={t('Orders of this customer')} />
                </>
              )}
              {account && <Row {...accountRow(account)} />}
            </div>
          ],
          [
            t('Price'),
            <Facts
              key="price"
              rows={[
                [t('Price'), num(price.grossTotal)],
                [t('Discount'), num(price.totalDiscount)],
                code && [
                  t('Discount code'),
                  <Two key="code" sub={code.returned_at && t('given back')}>
                    <bdi>{code.code}</bdi> ({num(code.amount)})
                  </Two>
                ],
                [t('Final price'), num(price.finalPayable)],
                [t('Paid|amount'), <Amount key="paid" value={order.paid_amount} />],
                order.refunded_amount > 0 && [
                  t('Refunded after delivery'),
                  num(order.refunded_amount)
                ]
              ]}
            />
          ],
          [
            t('Payments'),
            <div key="payments">
              {payments.map((payment) => (
                <Row
                  key={payment.id}
                  to={`/payments/${payment.id}`}
                  title={
                    <>
                      {numberOf(payment.id)} {t(methodName(payment.method))}
                    </>
                  }
                  right={num(payment.total)}
                  sub={
                    <Two
                      sub={
                        payment.verified_by &&
                        t('Verified by {name}', { name: payment.verified_by })
                      }
                    >
                      {when(payment.paid_at)}{' '}
                      <bdi>
                        {[payment.bank_name, payment.card_number].filter(Boolean).join(' ')}
                      </bdi>
                    </Two>
                  }
                  subRight={<Status value={payment.status} />}
                />
              ))}
              {!payments.length && (
                <p className="muted">
                  {t('No payment is linked to this order. It may have been paid from the balance.')}
                </p>
              )}
            </div>
          ],
          [
            t('Transactions'),
            <div key="transactions">
              {transactions.map((row) => (
                <Row key={row.id} {...transactionRow(row)} />
              ))}
              {!transactions.length && (
                <p className="muted">{t('No money has moved for this order.')}</p>
              )}
            </div>
          ],
          [
            t('History'),
            <Facts
              key="history"
              rows={orderHistory(details).map((row, i) => [
                <span key={i}>{when(row.at)}</span>,
                <Two key="text" sub={row.by && t('by {name}', { name: row.by })}>
                  <bdi>{row.text}</bdi>
                </Two>
              ])}
            />
          ]
        ]}
      />
      {Form && <Form order={order} onClose={close} />}
      {open === 'cancel' && <CancelOrder id={order.id} onClose={close} />}
    </>
  );
};

const Order = () => {
  const { id } = useParams();
  const details = useGet(`orders/${id}/details`);
  useTitle(t('Order {id}', { id: numberOf(id) }));
  return (
    <div className="ui">
      <Loaded state={details} missing={t('This order does not exist')} back="/orders">
        {(data) => <Details key={data.order.id} details={data} />}
      </Loaded>
    </div>
  );
};

export default Order;
