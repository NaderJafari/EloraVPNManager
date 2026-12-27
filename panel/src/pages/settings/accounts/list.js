import { listed, when } from 'ui/format';
import { ltr, m } from 'ui/i18n';
import { OnOff } from 'ui/kit';

export const ownerOf = ({ owner_name: name, owner_family: family }) =>
  [name, family].filter(Boolean).join(' ');

/** A card number as it stands on the card. */
export const cardOf = (number) => ltr(String(number || '—').replace(/(\d{4})(?=\d)/g, '$1 '));

export const bankList = {
  // the list is a tab of the settings; its records stand beside it
  path: '/settings',
  url: 'payment-accounts/',
  name: 'payment_accounts',
  title: m('Payment accounts'),
  heading: 'h2',
  sort: '-created',
  sorts: [
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') }
  ],
  open: ({ id }) => `/settings/accounts/${id}`,
  side: (account) => [
    <bdi key="bank">{account.bank_name || ownerOf(account)}</bdi>,
    <OnOff key="on" on={account.enable} />,
    listed(ownerOf(account)),
    ltr(`··${String(account.card_number || '').slice(-4)}`)
  ],
  columns: [
    { head: m('Bank'), cell: (account) => <bdi>{account.bank_name || '—'}</bdi> },
    { head: m('Owner'), cell: (account) => <bdi>{ownerOf(account) || '—'}</bdi> },
    { head: m('Card number'), cell: (account) => cardOf(account.card_number) },
    { head: m('Account number'), cell: (account) => ltr(account.account_number || '—') },
    { head: m('Status'), cell: ({ enable }) => <OnOff on={enable} /> },
    { head: m('Modified'), cell: (account) => when(account.modified_at) }
  ]
};
