import { getOrderNetAmount } from 'pages/components/user_info/customerStats';
import { id, num, when } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Amount, Name, Status, Two } from 'ui/kit';
import { priceOf, waitsAsReserve } from './rules';

export const ORDER_STATUSES = [
  { id: 'OPEN', name: m('Open') },
  { id: 'PENDING', name: m('Pending') },
  { id: 'CANCELED', name: m('Canceled') },
  { id: 'PAID', name: m('Paid') },
  { id: 'COMPLETED', name: m('Completed') }
];

/** What the customer pays or paid for an order; what went back is not counted. */
export const finalPrice = (order) => priceOf(order).finalPayable;

export const planName = (order) => order.service?.name || t('Custom plan');

export const orderRow = (order) => ({
  to: `/orders/${order.id}`,
  title: (
    <>
      {id(order.id)} <bdi>{planName(order)}</bdi>
    </>
  ),
  right: num(getOrderNetAmount({ ...order, refunded_amount: 0 })),
  sub: when(order.created_at),
  subRight: <Status value={order.status} />
});

export const orderList = {
  path: '/orders',
  url: 'orders',
  name: 'orders',
  title: m('Orders'),
  sort: '-modified',
  sorts: [
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') },
    { id: 'total', name: m('Total') },
    { id: 'status', name: m('Status') }
  ],
  tabs: { param: 'status', options: ORDER_STATUSES },
  filters: [{ name: 'user_id', label: m('Customer'), type: 'customer' }],
  open: ({ id: number }) => `/orders/${number}`,
  side: (order) => [
    <Name key="name" user={order.user} />,
    num(finalPrice(order)),
    id(order.id),
    <Status key="status" value={order.status} />
  ],
  columns: [
    { head: m('Order'), cell: (order) => id(order.id) },
    { head: m('User'), cell: ({ user }) => (user ? <Name user={user} /> : t('Deleted customer')) },
    { head: m('Account'), cell: ({ account }) => account && <bdi>{account.email}</bdi> },
    { head: m('Service'), cell: (order) => <bdi>{planName(order)}</bdi> },
    { head: m('Final price'), num: true, cell: (order) => num(finalPrice(order)) },
    {
      head: m('Paid|amount'),
      num: true,
      cell: ({ paid_amount: paid }) => <Amount value={paid} />
    },
    {
      head: m('Status'),
      cell: (order) => (
        <Two sub={waitsAsReserve(order) && t('Reserve')}>
          <Status value={order.status} />
        </Two>
      )
    },
    {
      head: m('Created'),
      cell: (order) => (
        <Two sub={t('changed {time}', { time: when(order.modified_at) })}>
          {when(order.created_at)}
        </Two>
      )
    }
  ]
};
