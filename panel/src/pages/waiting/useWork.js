import { useGet } from 'ui/data';
import { parseServerTime } from 'utils';
import { waitsAsReserve } from 'pages/orders/rules';

const LIMIT = 100;
const PAID_LIMIT = 1000; // many may be reserves, which hide a stuck one behind them
const DELIVERY_MINUTES = 10; // a paid order is normally delivered within a minute

const oldest = (status, limit = LIMIT) => ({ status, sort: 'created', limit });

/** What an admin has to do, the longest waiting first, and how much of it there is. */
export const workOf = ({ topups, open, pending, paid }, now = Date.now()) => {
  const stuck = paid.orders.filter(
    (order) =>
      !waitsAsReserve(order) &&
      now - parseServerTime(order.modified_at).valueOf() > DELIVERY_MINUTES * 60 * 1000
  );
  const items = [
    ...topups.payments.map((payment) => ({
      kind: 'payment',
      user: payment.user,
      at: payment.created_at,
      payment
    })),
    ...[...open.orders, ...pending.orders].map((order) => ({
      kind: 'unpaid',
      user: order.user,
      at: order.created_at,
      order
    })),
    ...stuck.map((order) => ({ kind: 'stuck', user: order.user, at: order.modified_at, order }))
  ].sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return {
    items,
    total: topups.total + open.total + pending.total + stuck.length,
    // shortcut: at most 100 of each kind are read, enough until that many wait at once
    isCut: [topups, open, pending].some(({ total }) => total > LIMIT) || paid.total > PAID_LIMIT
  };
};

/** With `countOnly` the lists whose number the server gives are not read whole. */
const useWork = (every, countOnly) => {
  const options = { every };
  const limit = countOnly ? 1 : LIMIT;
  const topups = useGet('payments', oldest('PENDING', limit), options);
  const open = useGet('orders', oldest('OPEN', limit), options);
  const pending = useGet('orders', oldest('PENDING', limit), options);
  const paid = useGet('orders', oldest('PAID', PAID_LIMIT), { every, rows: 'orders' });
  const all = [topups, open, pending, paid];
  const ready = all.every(({ data }) => data);
  return {
    data: ready
      ? {
          ...workOf({
            topups: topups.data,
            open: open.data,
            pending: pending.data,
            paid: paid.data
          }),
          payments: topups.data.total,
          unpaid: open.data.total + pending.data.total
        }
      : undefined,
    failed: all.some(({ failed }) => failed),
    reload: () => all.forEach(({ reload }) => reload())
  };
};

export default useWork;
