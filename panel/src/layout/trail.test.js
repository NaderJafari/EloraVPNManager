import { workOf } from 'pages/waiting/useWork';
import { nextTrail } from './MenuConfig';

jest.mock('ui/data', () => ({ useGet: jest.fn() }));

const go = (...places) =>
  places
    .reduce((trail, place) => nextTrail(trail, place), [])
    .map(({ pathname, search }) => pathname + search);

test('the path grows with records, and going back cuts it', () => {
  const list = { pathname: '/orders', search: '?status=OPEN' };
  const order = { pathname: '/orders/5' };
  const user = { pathname: '/users/7' };
  expect(go(list, order, user)).toEqual(['/orders?status=OPEN', '/orders/5', '/users/7']);
  expect(go(list, order, user, order)).toEqual(['/orders?status=OPEN', '/orders/5']);
  expect(go(list, order, { pathname: '/orders/6', state: { beside: true } })).toEqual([
    '/orders?status=OPEN',
    '/orders/6'
  ]);
  expect(go(user)).toEqual(['/users', '/users/7']);
  expect(go(list, order, { pathname: '/users' })).toEqual(['/users']);
});

test('what waits is sorted by time, and a paid order counts only after ten minutes', () => {
  const now = Date.parse('2026-05-01T12:00:00Z');
  const orders = (...rows) => ({ orders: rows, total: rows.length });
  const work = workOf(
    {
      topups: { payments: [{ id: 1, created_at: '2026-05-01T11:00:00' }], total: 1 },
      open: orders({ id: 2, created_at: '2026-05-01T10:00:00' }),
      pending: orders(),
      paid: orders(
        { id: 3, status: 'PAID', modified_at: '2026-05-01T11:30:00' },
        { id: 4, status: 'PAID', modified_at: '2026-05-01T11:55:00' }
      )
    },
    now
  );
  expect(work.items.map(({ kind }) => kind)).toEqual(['unpaid', 'payment', 'stuck']);
  expect(work).toMatchObject({ total: 3, isCut: false });
});
