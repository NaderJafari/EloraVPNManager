import { Link } from 'react-router-dom';
import { id, listed, plain, when } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Status } from 'ui/kit';

export const TYPES = [
  { id: 'payment', name: m('Payment') },
  { id: 'order', name: m('Order') },
  { id: 'transaction', name: m('Transaction') },
  { id: 'general', name: m('General') },
  { id: 'account', name: m('Account') },
  { id: 'used_traffic', name: m('Used traffic') },
  { id: 'expire_time', name: m('Expire time') }
];
export const NOTIFICATION_STATUSES = [
  { id: 'pending', name: m('Pending') },
  { id: 'canceled', name: m('Canceled') },
  { id: 'failed', name: m('Failed') },
  { id: 'sent', name: m('Sent') }
];
export const typeName = (type) => t(TYPES.find(({ id: key }) => key === type)?.name || type);

export const shortText = (message, length = 90) => {
  const text = plain(message).replace(/\s+/g, ' ').trim();
  return text.length > length ? `${text.slice(0, length)}…` : text;
};

// The server reads no single notification: the customer in the address leads to it.
export const notificationPath = ({ id: number, user_id: user }) =>
  `/notifications/${number}${user ? `?of=${user}` : ''}`;

export const notificationRow = (row) => ({
  to: notificationPath(row),
  title: <bdi>{shortText(row.message, 45)}</bdi>,
  right: <Status value={row.status} />,
  sub: listed(when(row.created_at), typeName(row.type))
});

export const notificationList = {
  path: '/notifications',
  url: 'notifications',
  name: 'notifications',
  title: m('Notifications'),
  sort: '-created',
  sorts: [
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') },
    { id: 'type', name: m('Type') },
    { id: 'level', name: m('Level') },
    { id: 'status', name: m('Status') },
    { id: 'approve', name: m('Approved') }
  ],
  tabs: { param: 'status', options: NOTIFICATION_STATUSES },
  filters: [
    { name: 'type_', label: m('Type'), type: 'select', options: TYPES },
    {
      name: 'approve',
      label: m('Approval'),
      type: 'select',
      options: [
        { id: '1', name: m('Approved') },
        { id: '0', name: m('Not approved') }
      ]
    },
    { name: 'user_id', label: m('Customer'), type: 'customer' },
    { name: 'campaign_id', label: m('Campaign number'), type: 'number' }
  ],
  open: notificationPath,
  side: (row) => [
    <bdi key="text">{shortText(row.message, 45)}</bdi>,
    <Status key="status" value={row.status} />,
    when(row.created_at)
  ],
  columns: [
    { head: m('Message'), cell: ({ message }) => <bdi>{shortText(message) || t('No text')}</bdi> },
    {
      head: m('Customer'),
      cell: ({ user_id: user }) =>
        user && (
          <Link className="link" to={`/users/${user}`}>
            {id(user)}
          </Link>
        )
    },
    { head: m('Status'), cell: ({ status }) => <Status value={status} /> },
    { head: m('Approved'), cell: ({ approve }) => (approve ? t('Yes') : t('No')) },
    { head: m('Type'), cell: ({ type }) => typeName(type) },
    { head: m('Details'), cell: ({ details }) => <bdi>{details}</bdi> },
    { head: m('Modified'), cell: ({ modified_at: at }) => when(at) }
  ]
};
