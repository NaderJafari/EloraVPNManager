import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { sanitizeTelegramHtml } from 'pages/campaigns/telegramHtml';
import { CancelOrder, ReversePayment } from 'pages/components/BalanceCorrection';
import { orderRow } from 'pages/orders/list';
import { canCancelOrder } from 'pages/orders/rules';
import { paymentRow } from 'pages/payments/list';
import { useGet } from 'ui/data';
import { id as numberOf, plus, when } from 'ui/format';
import { t } from 'ui/i18n';
import { Amount, Button, Facts, Name, Row } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import { typeName } from './list';
import TransactionForm from './TransactionForm';

const Details = ({ transaction }) => {
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const { user, order } = transaction;
  const payment = useGet(transaction.payment_id ? `payments/${transaction.payment_id}` : null).data;
  // only a row made by hand is corrected by its opposite; others by their order or payment
  const canAdjust =
    transaction.user_id &&
    !(transaction.order_id || transaction.payment_id || transaction.reverses_transaction_id);

  return (
    <>
      <Record
        title={t('Transaction {id}', { id: numberOf(transaction.id) })}
        sub={<span className="muted">{typeName(transaction.type)}</span>}
        big={
          <span className={transaction.amount < 0 ? 'bad' : undefined}>
            {plus(transaction.amount)} <span className="unit">{t('Toman')}</span>
          </span>
        }
        body={
          transaction.description && (
            // holds customer names, and rows stored before the server escaped them
            <p
              dir="auto"
              dangerouslySetInnerHTML={{ __html: sanitizeTelegramHtml(transaction.description) }}
            />
          )
        }
        actions={
          <>
            {canAdjust && <Button onClick={() => setOpen('adjust')}>{t('Adjust')}</Button>}
            {canCancelOrder(order) && (
              <Button kind="del" onClick={() => setOpen('cancel')}>
                {t('Cancel order')}
              </Button>
            )}
            {payment?.status === 'PAID' && (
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
              {order && <Row {...orderRow(order)} />}
              {payment && <Row {...paymentRow(payment)} />}
              {transaction.reverses_transaction_id && (
                <Row
                  to={`/transactions/${transaction.reverses_transaction_id}`}
                  title={t('Reverses transaction {id}', {
                    id: numberOf(transaction.reverses_transaction_id)
                  })}
                />
              )}
            </div>
          ],
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('Reason'), transaction.reason ? <bdi>{transaction.reason}</bdi> : t('None')],
                [
                  t('Made by'),
                  transaction.created_by || t('The customer, the system, or not saved')
                ],
                [t('Created'), when(transaction.created_at)],
                [t('Changed'), when(transaction.modified_at)]
              ]}
            />
          ]
        ]}
      />
      {open === 'adjust' && <TransactionForm opposite={transaction} onClose={close} />}
      {open === 'cancel' && <CancelOrder id={order.id} onClose={close} />}
      {open === 'reverse' && <ReversePayment id={payment.id} onClose={close} />}
    </>
  );
};

const Transaction = () => {
  const { id } = useParams();
  const transaction = useGet(`transactions/${id}`);
  useTitle(t('Transaction {id}', { id: numberOf(id) }));
  return (
    <div className="ui">
      <Loaded
        state={transaction}
        missing={t('This transaction does not exist')}
        back="/transactions"
      >
        {(data) => <Details key={data.id} transaction={data} />}
      </Loaded>
    </div>
  );
};

export default Transaction;
