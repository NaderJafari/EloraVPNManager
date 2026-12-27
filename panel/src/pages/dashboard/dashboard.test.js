import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HttpService from 'components/httpService';
import { ADMIN, renderWithStore } from 'testUtils';
import Dashboard, { trafficOf } from '.';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const GB = 1024 ** 3;
// newest first, as the server sends it
const REPORT = [
  { date: '2026-05-01T10:00:00', download: 3 * GB, upload: GB, count: 4 },
  { date: '2026-05-01T09:00:00', download: GB, upload: 0, count: 1 }
];

let down, get;
beforeEach(() => {
  down = [];
  const answers = {
    'accounts/report': { active: 7, total: 10 },
    payments: { total: 3 },
    orders: { total: 0 },
    'accounts/report_used_traffic': REPORT,
    'host-zones': { host_zones: [{ id: 5, name: 'Germany' }] },
    version: { version: '1.2.3', build_date: '2026-05-01' }
  };
  get = jest.fn((url) =>
    down.includes(url) ? Promise.reject(new Error('down')) : Promise.resolve({ data: answers[url] })
  );
  HttpService.mockReturnValue({ get });
});
const show = () => renderWithStore(<Dashboard />, { me: ADMIN });
const asked = () =>
  get.mock.calls.filter(([url]) => url === 'accounts/report_used_traffic').pop()[1].params;

test('the sums, the average and the order of the chart', () => {
  const traffic = trafficOf(REPORT);
  expect(traffic).toMatchObject({ download: 4, upload: 1, people: 3 });
  expect(traffic.rows.map(({ count }) => count)).toEqual([1, 4]);
  expect(trafficOf([])).toEqual({ rows: [], download: 0, upload: 0, people: 0 });
});

test('the four figures open what they count', async () => {
  show();
  expect(await screen.findByText('of 10, 3 off. Test accounts are left out')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Pending payments/ })).toHaveAttribute(
    'href',
    '/payments?status=PENDING'
  );
  expect(screen.getByRole('link', { name: /Open orders/ })).toHaveTextContent('0');
  expect(await screen.findByText('5.00 GB')).toBeInTheDocument();
});

test('one figure can fail alone, is not a zero, and can be tried again', async () => {
  down = ['orders'];
  show();
  const orders = () => screen.getByRole('link', { name: /Open orders/ });
  await waitFor(() => expect(orders()).toHaveTextContent('Not loaded'));
  expect(screen.getByRole('link', { name: /Active accounts/ })).toHaveTextContent('7');
  down = [];
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(orders()).toHaveTextContent('Not yet paid'));
});

test('period and zone are asked for, own days only once both are chosen', async () => {
  show();
  await screen.findByText('5.00 GB');
  expect(asked()).toMatchObject({ trunc: 'hour', host_zone_id: 0, account_id: 0 });
  await userEvent.selectOptions(screen.getByLabelText('Zone'), 'Germany');
  await waitFor(() => expect(asked().host_zone_id).toBe(5));
  await userEvent.click(screen.getByRole('button', { name: '1 week' }));
  await waitFor(() => expect(asked().trunc).toBe('day'));

  const calls = get.mock.calls.length;
  await userEvent.click(screen.getByRole('button', { name: 'Custom' }));
  expect(screen.getByText('Choose the first and the last day.')).toBeInTheDocument();
  expect(get).toHaveBeenCalledTimes(calls);
  fireEvent.change(screen.getByLabelText('First day'), { target: { value: '1405/2/1' } });
  fireEvent.change(screen.getByLabelText('Last day'), { target: { value: '1405/2/2' } });
  await userEvent.click(screen.getByRole('button', { name: 'Show' }));
  await waitFor(() =>
    expect(asked()).toMatchObject({
      start_date: '2026-04-20T20:30:00.000Z',
      end_date: '2026-04-22T20:29:59.999Z',
      host_zone_id: 5
    })
  );
});
