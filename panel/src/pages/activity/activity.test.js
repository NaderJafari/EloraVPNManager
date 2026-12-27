import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HttpService from 'components/httpService';
import dayjs from 'dayjs';
import { MemoryRouter } from 'react-router-dom';
import Activity from '.';
import { actorText, showValue, toQuery } from './activityFormat';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const NOW = dayjs('2026-05-31T15:00');
const midnight = (day) => dayjs(`${day}T00:00+03:30`).toISOString();

test('with no dates the search starts 30 days back', () => {
  expect(toQuery({ kind: 'event', q: '', user_id: null }, NOW)).toEqual({
    kind: 'event',
    start_date: midnight('2026-05-01')
  });
});

test.each(['order_id', 'payment_id', 'account_id'])('a search by %s looks at all dates', (name) => {
  expect(toQuery({ [name]: '12' }, NOW)).toEqual({ [name]: '12' });
});

test('chosen dates are kept, and the last day is included', () => {
  expect(toQuery({ order_id: '1', start_date: '2026-03-01', end_date: '2026-03-02' }, NOW)).toEqual(
    {
      order_id: '1',
      start_date: midnight('2026-03-01'),
      end_date: midnight('2026-03-03')
    }
  );
  expect(toQuery({ end_date: '2026-03-02' }, NOW)).toEqual({ end_date: midnight('2026-03-03') });
});

test('who did it', () => {
  expect(actorText({ actor_type: 'customer', actor_name: '111' })).toBe('Customer');
  expect(actorText({ actor_type: 'admin', actor_name: 'boss' })).toBe('boss');
  expect(actorText({ actor_type: 'admin', actor_name: null })).toBe('Admin');
  expect(actorText({ actor_type: 'system', actor_name: 'orders' })).toBe('System (orders)');
  expect(actorText({ actor_type: 'system', actor_name: null })).toBe('System');
});

test('values of the details as the rest of the panel shows them', () => {
  // 21:00 UTC is already the next day in Tehran
  expect(showValue('expired_at', '2026-03-21T21:00:00.123456')).toBe('1405/1/2 00:30');
  expect(showValue('data_limit', 5 * 1024 ** 3)).toBe('5.00 GB');
  expect(showValue('used_traffic', 0)).toBe('0.00 GB');
  expect(showValue('ip_limit', 2)).toBe('2');
  expect(showValue('data_limit', 0)).toBe('Unlimited');
  expect(showValue('ip_limit', 0)).toBe('Unlimited');
  expect(showValue('data_limit', null)).toBe('—');
  expect(showValue('enable', false)).toBe('No');
});

const row = (id, fields) => ({
  id,
  created_at: '2026-05-01T10:00:00',
  kind: 'event',
  action: 'order.paid',
  actor_type: 'customer',
  actor_name: '111',
  user_id: 7,
  user_name: 'Sara',
  telegram_id: 111,
  order_id: 812,
  payment_id: null,
  account_id: null,
  amount: -200000,
  result: 'ok',
  summary: `Summary ${id}`,
  details: null,
  ...fields
});
const EDIT = row(3, {
  action: 'service.edited',
  actor_type: 'admin',
  actor_name: 'boss',
  summary: 'Service edited',
  details: { changed: { price: [100, 250], enable: [true, false] }, also_changed: ['uuid'] }
});
const ACTIONS = [
  { action: 'order.paid', label: 'Order paid', kind: 'event' },
  { action: 'service.edited', label: 'Service edited', kind: 'event' },
  { action: 'bot.menu', label: 'Menu button', kind: 'bot' }
];

const open = async (answer) => {
  const get = jest.fn((url, options) => {
    if (url === 'activity/actions') return Promise.resolve({ data: ACTIONS });
    if (url === 'activity') return answer(options.params);
    return Promise.resolve({ data: { users: [] } }); // the customer picker of the filters
  });
  HttpService.mockReturnValue({ get });
  render(
    <MemoryRouter initialEntries={['/activity']}>
      <Activity />
    </MemoryRouter>
  );
  await screen.findByRole('button', { name: 'Business events' });
  const asked = () => get.mock.calls.filter(([url]) => url === 'activity').map((c) => c[1].params);
  return { asked };
};
const page = (items, next = null) => Promise.resolve({ data: { items, next } });

test('opens on business events, and the tabs switch the kind', async () => {
  const { asked } = await open(() => page([row(1)]));
  expect(await screen.findByText('Summary 1')).toBeInTheDocument();
  expect(await screen.findByText('Order paid')).toBeInTheDocument();
  expect(asked()).toHaveLength(1);
  expect(asked()[0]).toMatchObject({ kind: 'event', start_date: expect.any(String) });

  await userEvent.click(screen.getByRole('button', { name: 'Bot activity' }));
  await waitFor(() => expect(asked().pop().kind).toBe('bot'));
  await userEvent.click(screen.getByRole('button', { name: 'All' }));
  await waitFor(() => expect(asked().pop().kind).toBeUndefined());
});

test('older entries are added until there are no more', async () => {
  const { asked } = await open(({ cursor }) =>
    cursor ? page([row(1)]) : page([row(2)], 'after-2')
  );
  await screen.findByText('Summary 2');
  await userEvent.click(screen.getByRole('button', { name: 'Load older' }));
  expect(await screen.findByText('Summary 1')).toBeInTheDocument();
  expect(screen.getByText('Summary 2')).toBeInTheDocument();
  expect(asked()[1]).toEqual({ ...asked()[0], cursor: 'after-2' });
  expect(screen.queryByRole('button', { name: 'Load older' })).toBeNull();
});

test('a changed filter starts over, and a late answer is ignored', async () => {
  let late;
  const { asked } = await open(({ q, kind }) => {
    if (q) return page([row(9)]);
    return kind === 'bot' ? new Promise((resolve) => (late = resolve)) : page([row(2)], 'after-2');
  });
  await screen.findByText('Summary 2');
  await userEvent.click(screen.getByRole('button', { name: 'Bot activity' }));
  await waitFor(() => expect(late).toBeDefined());
  await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'nine');
  expect(await screen.findByText('Summary 9')).toBeInTheDocument();
  expect(asked().pop()).toMatchObject({ q: 'nine', kind: 'bot' });
  expect(asked().pop().cursor).toBeUndefined();

  await act(async () => late({ data: { items: [row(5)], next: null } }));
  expect(screen.queryByText('Summary 5')).toBeNull();
  expect(screen.getByText('Summary 9')).toBeInTheDocument();
});

test('the filters are sent, and cleared', async () => {
  const { asked } = await open(() => page([]));
  await screen.findByText('No activity found');
  await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
  await userEvent.type(screen.getByLabelText('Order number'), '812');
  await userEvent.selectOptions(screen.getByLabelText('Result'), 'refused');
  await userEvent.click(screen.getByRole('button', { name: 'Show' }));
  await waitFor(() =>
    expect(asked().pop()).toEqual({ kind: 'event', order_id: '812', result: 'refused' })
  );
  await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  await waitFor(() => expect(asked().pop().order_id).toBeUndefined());
});

test('an event is chosen by its name, and dropped with its tab', async () => {
  const { asked } = await open(() => page([]));
  await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
  expect(screen.queryByRole('option', { name: 'Menu button' })).toBeNull();
  await userEvent.selectOptions(screen.getByLabelText('Event'), 'Order paid');
  await userEvent.click(screen.getByRole('button', { name: 'Show' }));
  await waitFor(() => expect(asked().pop().action).toBe('order.paid'));
  await userEvent.click(screen.getByRole('button', { name: 'Bot activity' }));
  await waitFor(() => expect(asked().pop().kind).toBe('bot'));
  expect(asked().pop().action).toBeUndefined();
});

test('a failed load says so and can be tried again', async () => {
  let isDown = true;
  await open(() => (isDown ? Promise.reject(new Error('down')) : page([row(1)])));
  expect(await screen.findByText('This could not be loaded')).toBeInTheDocument();
  expect(screen.queryByText('No activity found')).toBeNull();
  isDown = false;
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Summary 1')).toBeInTheDocument();
  expect(screen.queryByText('This could not be loaded')).toBeNull();
});

test('older entries that fail to load keep the list, and can be tried again', async () => {
  let isDown = true;
  await open(({ cursor }) => {
    if (!cursor) return page([row(2)], 'after-2');
    return isDown ? Promise.reject(new Error('down')) : page([row(1)]);
  });
  await screen.findByText('Summary 2');
  await userEvent.click(screen.getByRole('button', { name: 'Load older' }));
  await screen.findByRole('alert');
  isDown = false;
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Summary 1')).toBeInTheDocument();
  expect(screen.getByText('Summary 2')).toBeInTheDocument();
});

test('a row opens its details by keyboard', async () => {
  await open(() => page([EDIT]));
  (await screen.findByRole('button', { name: 'Service edited' })).focus();
  await userEvent.keyboard('{Enter}');
  const dialog = await screen.findByRole('dialog');
  const line = (name) => within(dialog).getByRole('row', { name });
  expect(line(/Price/)).toHaveTextContent('Price100250');
  expect(line(/Enable/)).toHaveTextContent('EnableYesNo');
  expect(within(dialog).getByText('Uuid')).toBeInTheDocument();
  expect(within(dialog).getByText('boss')).toBeInTheDocument();
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});
