import { contactOf } from 'ui/CustomerField';
import { dayOf, num } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Amount, Chip, Name, OnOff, Two } from 'ui/kit';
import SEGMENTS from './segments';

const YES_NO = [
  { id: '1', name: m('Yes') },
  { id: '0', name: m('No') }
];

export const UserState = ({ user }) =>
  user.banned ? <Chip tone="no">{t('Banned')}</Chip> : <OnOff on={user.enable} />;

// the numbers of a row come with `with_stats`
export const userList = {
  path: '/users',
  url: 'users',
  name: 'users',
  title: m('Users'),
  fixed: { with_stats: true },
  sort: '-created',
  sorts: [
    { id: 'created', name: m('Joined') },
    { id: 'modified', name: m('Modified') },
    { id: 'balance', name: m('Balance') },
    { id: 'invited', name: m('Invited friends') },
    { id: 'spent', name: m('Total spent') },
    { id: 'first_name', name: m('First name') },
    { id: 'last_name', name: m('Last name') },
    { id: 'telegram_username', name: m('Telegram username') }
  ],
  tabs: { param: 'segment', all: 'all', options: SEGMENTS.filter(({ id }) => id !== 'all') },
  filters: [
    { name: 'enable', label: m('Enabled'), type: 'select', options: YES_NO },
    { name: 'banned', label: m('Banned'), type: 'select', options: YES_NO },
    { name: 'has_referrer', label: m('Invited by a friend'), type: 'select', options: YES_NO },
    { name: 'referral_user_id', label: m('Referred by'), type: 'customer' },
    { name: 'balance_min', label: m('Balance from'), type: 'number', signed: true },
    { name: 'balance_max', label: m('Balance to'), type: 'number', signed: true },
    { name: 'created_from', label: m('Joined from'), type: 'from' },
    { name: 'created_to', label: m('Joined to'), type: 'to' }
  ],
  open: ({ id }) => `/users/${id}`,
  side: (user) => [
    <Name key="name" user={user} />,
    <Amount key="balance" value={user.balance} />,
    contactOf(user)
  ],
  columns: [
    {
      head: m('User'),
      cell: (user) => (
        <Two sub={contactOf(user)}>
          <Name user={user} />
        </Two>
      )
    },
    { head: m('Referred by'), cell: ({ referrer_name: name }) => name && <bdi>{name}</bdi> },
    { head: m('Balance'), num: true, cell: ({ balance }) => <Amount value={balance} /> },
    {
      head: m('Accounts'),
      num: true,
      cell: (user) => `${num(user.active_accounts)} / ${num(user.total_accounts)}`
    },
    {
      head: m('Bonus'),
      num: true,
      cell: (user) => (
        <Two sub={t('{n} invited', { n: num(user.invited_count) })}>{num(user.bonus_total)}</Two>
      )
    },
    {
      head: m('Spent'),
      num: true,
      cell: (user) => (
        <Two sub={t('paid {amount}', { amount: num(user.total_paid) })}>
          {num(user.total_spent)}
        </Two>
      )
    },
    { head: m('Enabled'), cell: (user) => <UserState user={user} /> },
    { head: m('Joined'), cell: ({ created_at: joined }) => dayOf(joined) }
  ]
};
