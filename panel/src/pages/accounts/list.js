import { dayOf, id, num, timeLeft, usage, when } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Bar, OnOff, Two } from 'ui/kit';
import { timeLeft as timeUsed } from 'utils';

export const period = ({ started_at: start, expired_at: end }) =>
  end && t('{from} to {to}', { from: dayOf(start), to: dayOf(end) });

export const accountList = {
  path: '/accounts',
  url: 'accounts',
  name: 'accounts',
  title: m('Accounts'),
  sort: 'expire',
  sorts: [
    { id: 'expire', name: m('End date') },
    { id: 'used-traffic-percent', name: m('Used traffic %') },
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') },
    { id: 'used-traffic', name: m('Used traffic') },
    { id: 'data-limit', name: m('Data limit') }
  ],
  tabs: {
    param: 'enable',
    options: [
      { id: 'true', name: m('Active') },
      { id: 'false', name: m('Disabled') }
    ]
  },
  filters: [{ name: 'user_id', label: m('Customer'), type: 'customer' }],
  open: ({ id: number }) => `/accounts/${number}`,
  side: (account) => [
    <bdi key="name">{account.full_name}</bdi>,
    timeLeft(account).text,
    account.service_title && <bdi key="service">{account.service_title}</bdi>,
    usage(account)
  ],
  columns: [
    { head: m('Customer'), cell: ({ full_name: name }) => <bdi>{name || t('No name')}</bdi> },
    {
      head: m('Service'),
      cell: (account) => (
        <Two
          sub={
            <>
              {id(account.id)} <bdi>{account.email}</bdi>
            </>
          }
        >
          <bdi>{account.service_title}</bdi>
        </Two>
      )
    },
    {
      head: m('Usage'),
      cell: (account) => (
        <>
          {usage(account)}
          {account.data_limit > 0 && (
            <>
              <Bar percent={account.used_traffic_percent} />
              <span className="muted small">
                {t('{n} % used', { n: num(account.used_traffic_percent) })}
              </span>
            </>
          )}
        </>
      )
    },
    {
      head: m('Time left'),
      cell: (account) => (
        <>
          {timeLeft(account).text}
          {account.expired_at && <Bar percent={timeUsed(account).value} />}
          <span className="muted small">{period(account)}</span>
        </>
      )
    },
    { head: m('Status'), cell: ({ enable }) => <OnOff on={enable} /> },
    { head: m('Modified'), cell: ({ modified_at: at }) => when(at) }
  ]
};
