import { id, plus, num } from 'ui/format';
import { t } from 'ui/i18n';

const transactionText = ({ type, amount }) => {
  if (type === 'ORDER')
    return amount < 0 ? t('Charged from the balance') : t('Given back to the balance');
  if (type === 'PAYMENT') return t('Payment added to the balance');
  if (type === 'BONUS') return t('Bonus added to the balance');
  return t('Balance corrected');
};

/** Everything with a stored date, oldest first. When an order was delivered is not stored. */
export const orderHistory = ({ order, payments, transactions, code }) =>
  [
    { at: order.created_at, text: t('Order created') },
    code && { at: code.created_at, text: t('Discount code {code} used', { code: code.code }) },
    ...payments.map((payment) => ({
      at: payment.created_at,
      text: `${t('Payment {id} recorded', { id: id(payment.id) })}: ${num(payment.total)}`
    })),
    ...transactions.map((row) => ({
      at: row.created_at,
      text: `${transactionText(row)}: ${plus(row.amount)}`,
      by: row.created_by
    })),
    // a canceled order never changes again
    order.status === 'CANCELED' && {
      at: order.modified_at,
      text: `${t('Order canceled')}${order.cancel_reason ? `: ${order.cancel_reason}` : ''}`,
      by: order.canceled_by
    },
    code?.returned_at && {
      at: code.returned_at,
      text: t('Discount code {code} given back', { code: code.code })
    }
  ]
    .filter(Boolean)
    // the sort keeps the order above for equal times
    .sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
