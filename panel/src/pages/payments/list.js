import { id, num, when } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { Amount, Name, Status, Two } from 'ui/kit';
import BankField, { BankName } from './BankField';
import { METHODS, methodName, PAYMENT_STATUSES, verifyState, waitsForApproval } from './rules';

export const Verified = ({ payment }) => {
  const { text, name, sub, at } = verifyState(payment);
  return <Two sub={at ? when(at) : t(sub)}>{t(text, { name })}</Two>;
};

export const amountOf = (payment) => payment.total || payment.submitted_amount || 0;

export const paymentRow = (payment) => ({
  to: `/payments/${payment.id}`,
  title: `${id(payment.id)} ${payment.payment_account?.bank_name || ''}`,
  right: num(amountOf(payment)),
  sub: when(payment.paid_at),
  subRight: <Status value={payment.status} />
});

export const paymentList = {
  path: '/payments',
  url: 'payments',
  name: 'payments',
  title: m('Payments'),
  sort: '-modified',
  sorts: [
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') },
    { id: 'total', name: m('Total') },
    { id: 'status', name: m('Status') }
  ],
  tabs: { param: 'status', options: PAYMENT_STATUSES },
  filters: [
    { name: 'method', label: m('Method'), type: 'select', options: METHODS },
    {
      name: 'verify',
      label: m('Verification'),
      type: 'select',
      options: [
        { id: 'true', name: m('Verified') },
        { id: 'false', name: m('Unverified') }
      ]
    },
    { name: 'payment_account_id', label: m('Bank account'), Input: BankField, Shown: BankName },
    { name: 'user_id', label: m('Customer'), type: 'customer' },
    { name: 'start_date', label: m('Paid from'), type: 'from' },
    { name: 'end_date', label: m('Paid to'), type: 'to' }
  ],
  open: ({ id: number }) => `/payments/${number}`,
  side: (payment) => [
    <Name key="name" user={payment.user} />,
    num(amountOf(payment)),
    id(payment.id),
    <Status key="status" value={payment.status} />
  ],
  columns: [
    { head: m('Payment'), cell: (payment) => id(payment.id) },
    { head: m('User'), cell: ({ user }) => (user ? <Name user={user} /> : t('Deleted customer')) },
    {
      head: m('Amount'),
      num: true,
      cell: (payment) =>
        waitsForApproval(payment) ? (
          <Two sub={t('submitted')}>{num(payment.submitted_amount)}</Two>
        ) : (
          <Amount value={payment.total} />
        )
    },
    { head: m('Order'), cell: ({ order_id: order }) => (order ? id(order) : '') },
    {
      head: m('Bank account'),
      cell: ({ payment_account: account }) =>
        account && (
          <Two sub={account.card_number && ltr(account.card_number)}>
            <bdi>{account.bank_name}</bdi>
          </Two>
        )
    },
    {
      head: m('Status'),
      cell: ({ status, method }) => (
        <Two sub={t(methodName(method))}>
          <Status value={status} />
        </Two>
      )
    },
    { head: m('Verified by'), cell: (payment) => <Verified payment={payment} /> },
    {
      head: m('Paid|time'),
      cell: (payment) => (
        <Two sub={t('changed {time}', { time: when(payment.modified_at) })}>
          {when(payment.paid_at)}
        </Two>
      )
    }
  ]
};
