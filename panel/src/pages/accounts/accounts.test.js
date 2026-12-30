import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import HttpService from 'components/httpService';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AccountForm from './AccountForm';
import Account from './details';
import dayjs from 'dayjs';
import { withMoreDays } from './rows';
import { usageOf } from './Usage';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const NOW = dayjs('2026-05-10T00:00:00Z');
const GB = 1024 ** 3;
const account = {
  id: 1,
  enable: true,
  data_limit: 5 * GB,
  used_traffic: GB,
  expired_at: '2026-05-12T00:00:00'
};

test('more days start at the end of a running account and at now for an ended one', () => {
  expect(withMoreDays(account, 3, NOW)).toMatchObject({
    expired_at: '2026-05-15T00:00:00.000Z',
    enable: true
  });
  const ended = { ...account, enable: false, expired_at: '2026-05-01T00:00:00' };
  expect(withMoreDays(ended, 3, NOW)).toMatchObject({
    expired_at: '2026-05-13T00:00:00.000Z',
    enable: true
  });
});

test('more days do not turn on what an admin turned off or what has no data left', () => {
  expect(withMoreDays({ ...account, enable: false }, 1, NOW).enable).toBe(false);
  const empty = { ...account, enable: false, used_traffic: 5 * GB, expired_at: '2026-05-01' };
  expect(withMoreDays(empty, 1, NOW).enable).toBe(false);
});

test('usage is summed in GB, the oldest first', () => {
  const report = [
    { date: '2026-05-02', download: 3 * GB, upload: GB },
    { date: '2026-05-01', download: GB, upload: null }
  ];
  const { rows, download, upload, average } = usageOf(report);
  expect(rows.map(({ date }) => date)).toEqual(['2026-05-01', '2026-05-02']);
  expect([download, upload, average]).toEqual([4, 1, 2]);
  expect(usageOf([]).average).toBe(0);
});

test('an edit keeps the days that were added while the form was open', async () => {
  const account = {
    id: 7,
    user_id: 1,
    enable: true,
    data_limit: 0,
    expired_at: '2027-01-01T00:00:00',
    ip_limit: 0,
    host_zone_id: 2,
    uuid: 'u',
    email: 'e',
    user_title: ''
  };
  const later = { ...account, expired_at: '2027-01-08T00:00:00', data_limit: 5 * 1024 ** 3 };
  const zones = { host_zones: [{ id: 2, name: 'Germany' }] };
  const get = jest.fn((url) =>
    Promise.resolve({ data: url === 'host-zones' ? zones : url === 'accounts/7' ? later : {} })
  );
  const put = jest.fn(() => Promise.resolve({ data: {} }));
  HttpService.mockReturnValue({ get, put });
  render(<AccountForm account={account} onClose={() => {}} />);
  await act(async () => {});
  fireEvent.change(screen.getByLabelText(/IP limit/), { target: { value: '3' } });
  await act(async () => fireEvent.click(screen.getByText('Save')));
  expect(put).toHaveBeenCalledTimes(1);
  expect(put.mock.calls[0][1]).toMatchObject({
    ip_limit: 3,
    data_limit: later.data_limit,
    expired_at: '2027-01-08T00:00:00.000Z'
  });
});

test('the buttons say it when more days turn an account on', async () => {
  const off = { ...account, user_id: 1, enable: false, expired_at: '2026-01-01T00:00:00' };
  const show = async (data) => {
    HttpService.mockReturnValue({
      get: jest.fn((url) => Promise.resolve({ data: url === 'accounts/1' ? data : {} }))
    });
    const { unmount } = render(
      <MemoryRouter initialEntries={['/accounts/1']}>
        <Routes>
          <Route path="/accounts/:id" element={<Account />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByText('Add time');
    const said = screen.queryByText('This account is off. Adding days turns it on.');
    unmount();
    return Boolean(said);
  };
  expect(await show(off)).toBe(true);
  expect(await show({ ...off, used_traffic: 5 * GB })).toBe(false);
});

test('an account with automatic renewal shows it and can turn it off after asking', async () => {
  let data = { ...account, user_id: 1, auto_renew_service_id: 3, auto_renew_price: 1500 };
  const remove = jest.fn(() => {
    data = { ...data, auto_renew_service_id: null, auto_renew_price: null };
    return Promise.resolve({ data });
  });
  HttpService.mockReturnValue({
    get: jest.fn((url) => Promise.resolve({ data: url === 'accounts/1' ? data : {} })),
    delete: remove
  });
  render(
    <MemoryRouter initialEntries={['/accounts/1']}>
      <Routes>
        <Route path="/accounts/:id" element={<Account />} />
      </Routes>
    </MemoryRouter>
  );
  expect(await screen.findByText('1,500')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Turn off automatic renewal' }));
  expect(remove).not.toHaveBeenCalled();
  const dialog = within(screen.getByRole('dialog'));
  dialog.getByText('The customer gets a message. Only the customer can turn it on again.');
  await act(async () =>
    fireEvent.click(dialog.getByRole('button', { name: 'Turn off automatic renewal' }))
  );
  expect(remove).toHaveBeenCalledWith('accounts/1/auto_renew');
  await waitFor(() => expect(screen.queryByText('1,500')).toBeNull());
  expect(screen.queryByRole('button', { name: 'Turn off automatic renewal' })).toBeNull();
});
