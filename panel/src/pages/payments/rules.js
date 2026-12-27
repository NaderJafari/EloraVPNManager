import { m } from 'ui/i18n';

export const METHODS = [
  { id: 'MONEY_ORDER', name: m('Money order') },
  { id: 'ONLINE', name: m('Online') },
  { id: 'CRYPTOCURRENCIES', name: m('Cryptocurrencies') }
];
export const PAYMENT_STATUSES = [
  { id: 'PENDING', name: m('Pending') },
  { id: 'CANCELED', name: m('Canceled') },
  { id: 'PAID', name: m('Paid') }
];

export const methodName = (id) => METHODS.find((method) => method.id === id)?.name || id;

/**
 * A bot top-up starts with verify on, before anybody has looked at it, and keeps it when it is
 * rejected. Without a name only a paid one was approved by somebody.
 */
export const isConfirmed = (payment) =>
  Boolean(payment.verify && (payment.verified_by || payment.status === 'PAID'));

/** `{ text, name, sub, at }` in English: who stands behind a payment. */
export const verifyState = (payment) => {
  const { reviewed_by: name, status } = payment;
  if (!payment.verify) return { text: m('Unverified') };
  if (name && payment.reversed) return { text: m('Approved by {name}'), name, sub: m('Reversed') };
  if (name && status !== 'PENDING')
    return { text: status === 'PAID' ? m('Approved by {name}') : m('Rejected by {name}'), name };
  if (payment.verified_by)
    return { text: '{name}', name: payment.verified_by, at: payment.verified_at };
  return isConfirmed(payment)
    ? { text: m('Verified'), sub: m('No name saved') }
    : { text: m('Not confirmed') };
};

// `total` of a bot top-up is 0 until an admin approves it; the customer's own number is shown.
export const waitsForApproval = (payment) =>
  payment.status === 'PENDING' && !payment.total && payment.submitted_amount > 0;

/** The bonus of an approved bot top-up, as `calculate_bonus` on the server counts it. */
export const topupBonus = (amount, account) => {
  const { bonus_threshold: threshold, bonus_percent: percent } = account || {};
  if (threshold === null || threshold === undefined || !percent || !(amount > threshold)) return 0;
  return Math.floor((amount * percent) / 100);
};

const DAY = 24 * 60 * 60 * 1000;

/** Another payment of the same customer with the same amount, within a day of this one. */
export const sameAmount = (payment, others) => {
  const amount = payment.submitted_amount || payment.total;
  if (!amount) return undefined;
  return others.find(
    (other) =>
      other.id !== payment.id &&
      (other.submitted_amount || other.total) === amount &&
      Math.abs(new Date(other.created_at) - new Date(payment.created_at)) <= DAY
  );
};

/** What `PUT /payments/{id}` needs to approve or reject; everything else stays as it is. */
export const decision = (payment, status, total = payment.total) => ({
  user_id: payment.user_id,
  order_id: payment.order_id,
  payment_account_id: payment.payment_account_id,
  paid_at: payment.paid_at,
  verify: payment.verify,
  method: payment.method,
  total,
  status
});
