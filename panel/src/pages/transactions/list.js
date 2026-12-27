import { id, listed, plain, plus, when } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Name } from 'ui/kit';

export const TYPES = [
  { id: 'PAYMENT', name: m('Payment') },
  { id: 'ORDER', name: m('Order') },
  { id: 'BONUS', name: m('Bonus') },
  { id: 'ADJUSTMENT', name: m('Adjustment') }
];
export const typeName = (type) => t(TYPES.find((item) => item.id === type)?.name || type);

export const transactionRow = (transaction) => ({
  to: `/transactions/${transaction.id}`,
  title: (
    <bdi>{transaction.reason || plain(transaction.description) || typeName(transaction.type)}</bdi>
  ),
  right: plus(transaction.amount),
  sub: listed(
    when(transaction.created_at),
    transaction.created_by && t('by {name}', { name: transaction.created_by })
  ),
  subRight: typeName(transaction.type)
});

const Change = ({ amount }) => (
  <span className={amount < 0 ? 'bad' : undefined}>{plus(amount)}</span>
);

export const transactionList = {
  path: '/transactions',
  url: 'transactions',
  name: 'transactions',
  title: m('Transactions'),
  sort: '-modified',
  sorts: [
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') }
  ],
  tabs: { param: 'type_', options: TYPES },
  filters: [
    { name: 'user_id', label: m('Customer'), type: 'customer' },
    { name: 'order_id', label: m('Order number'), type: 'number' },
    { name: 'payment_id', label: m('Payment number'), type: 'number' },
    { name: 'start_date', label: m('From'), type: 'from' },
    { name: 'end_date', label: m('To'), type: 'to' }
  ],
  open: ({ id: number }) => `/transactions/${number}`,
  side: (row) => [
    <Name key="name" user={row.user} />,
    <Change key="amount" amount={row.amount} />,
    when(row.created_at),
    typeName(row.type)
  ],
  columns: [
    { head: m('Transaction'), cell: (row) => id(row.id) },
    { head: m('User'), cell: ({ user }) => (user ? <Name user={user} /> : t('Deleted customer')) },
    { head: m('Type'), cell: ({ type }) => typeName(type) },
    { head: m('Amount'), num: true, cell: ({ amount }) => <Change amount={amount} /> },
    { head: m('Order'), cell: ({ order_id: order }) => (order ? id(order) : '') },
    { head: m('Created'), cell: (row) => when(row.created_at) }
  ]
};
