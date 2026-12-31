import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HttpService from 'components/httpService';
import toast from 'react-hot-toast';
import { Link, Route, Routes } from 'react-router-dom';
import { OWNER, refused, renderWithStore, signIn } from 'testUtils';
import PaymentAccount from './accounts/details';
import Settings from '.';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('react-hot-toast', () => ({ __esModule: true, default: jest.fn() }));
jest.setTimeout(20000);

const LINKS = {
  CUSTOM_BASE_URL: 'https://example.com',
  SUBSCRIPTION_BASE_URL: 'https://example.com/api/sub'
};
const BASIC = { UVICORN_HOST: '0.0.0.0', UVICORN_PORT: '8080', ...LINKS };
const SSL = { UVICORN_SSL_CERTFILE: '/old.crt', UVICORN_SSL_KEYFILE: '/old.key' };
const INVITE = {
  levels: [
    { from_count: 0, points: 5, pay_on: 'purchase' },
    { from_count: 10, points: 9, pay_on: 'purchase' }
  ],
  friend_bonus: 5,
  friend_pay_on: 'join',
  order_percent: 2,
  monthly_cap: 0,
  invite_message: 'Hi {first_name} {invite_link}',
  share_text: 'Come {invite_link}',
  button_label: 'Share'
};
const BANK = {
  id: 3,
  user_id: 4,
  owner_name: 'Mina',
  owner_family: 'Example',
  bank_name: 'Mellat',
  card_number: '1111222233334444',
  account_number: '77',
  shaba: null,
  enable: true,
  min_payment_for_bot: 0,
  max_daily_transactions: 100,
  min_payment_amount: 0,
  max_daily_amount: 5,
  bonus_threshold: 1000,
  bonus_percent: 10,
  payment_notice: null,
  created_at: '2026-05-01T10:00:00',
  modified_at: '2026-05-01T10:00:00'
};

let stored, inDocker, post, put;
beforeEach(() => {
  signIn();
  inDocker = false;
  stored = { ...BASIC, ...SSL, TELEGRAM_CHANNEL: 'old_channel', NO_TAB_KEY: 'x' };
  // as the server: what JSON leaves out is not saved
  post = jest.fn((url, body) => {
    if (url === 'settings/bulk') Object.assign(stored, JSON.parse(JSON.stringify(body)).settings);
    return Promise.resolve({ data: {} });
  });
  put = jest.fn(() => Promise.resolve({ data: {} }));
  const answer = (url) =>
    ({
      settings: Object.entries(stored).map(([key, value]) => ({ key, value })),
      version: { managed_by_docker: inDocker },
      'referral/settings': INVITE,
      'campaigns/invite/bot': { bot_user_name: 'elora_bot' },
      'activity/settings': { bot_days: 90, event_days: 730 },
      'payment-accounts/': { payment_accounts: [BANK], total: 1 },
      'payment-accounts/3': BANK,
      services: {
        services: [
          { id: 7, name: 'Test plan', enable: true },
          { id: 8, name: 'Hidden plan', enable: false }
        ]
      }
    })[url];
  HttpService.mockReturnValue({
    get: jest.fn((url) => Promise.resolve({ data: answer(url) })),
    post,
    put
  });
});

const show = async (path = '/settings') => {
  renderWithStore(
    <>
      <Link to="/orders">Orders page</Link>
      <Routes>
        <Route path="/settings" element={<Settings />} />
        <Route path="/settings/accounts/:id" element={<PaymentAccount />} />
        <Route path="/orders" element={<h1>Orders</h1>} />
      </Routes>
    </>,
    { me: OWNER, path }
  );
};
const renderTab = () =>
  renderWithStore(<Settings />, { me: OWNER, path: '/settings?tab=renewal' });
const tab = (name) => userEvent.click(screen.getByRole('link', { name }));
const field = (label) => screen.findByLabelText(new RegExp(`^${label}`));
const change = async (label, value) => fireEvent.change(await field(label), { target: { value } });
const click = (name) => userEvent.click(screen.getByRole('button', { name }));
const save = async (call = post) => {
  const calls = call.mock.calls.length;
  await click('Save');
  await waitFor(() => expect(call).toHaveBeenCalledTimes(calls + 1));
  return JSON.parse(JSON.stringify(call.mock.calls[calls][1]));
};

test('each tab sends only its own settings, so it cannot overwrite another tab', async () => {
  await show();
  await field('Port');
  expect((await save()).settings).toEqual(BASIC);
  await tab('Telegram Bot');
  await change('Channel$', 'new_channel');
  expect((await save()).settings).toEqual({ TELEGRAM_CHANNEL: 'new_channel' });
  await tab('SSL');
  await field('File of the public');
  expect((await save()).settings).toEqual(SSL);
});

test('a saved value is there after another tab, one that failed is not', async () => {
  await show('/settings?tab=ssl');
  await change('File of the public', '/new.crt');
  await save();
  await tab('Basic');
  await field('Port');
  await tab('SSL');
  expect(await field('File of the public')).toHaveValue('/new.crt');

  post.mockRejectedValueOnce(refused(500, 'broken'));
  await change('File of the public', '/newer.crt');
  await save();
  await tab('Basic');
  await field('Port');
  await tab('SSL');
  expect(await field('File of the public')).toHaveValue('/new.crt');
});

test('in Docker, the port, the address and the certificate cannot be set', async () => {
  inDocker = true;
  // a port the form would refuse must not stop Save when its field is hidden
  stored.UVICORN_PORT = '443';
  await show();
  expect(await screen.findByText('Docker manages the port and the address.')).toBeInTheDocument();
  expect(screen.queryByLabelText(/^Port/)).toBeNull();
  expect((await save()).settings).toEqual(LINKS);
  await tab('SSL');
  expect(await screen.findByText('Docker manages the https certificate.')).toBeInTheDocument();
  expect(screen.queryByRole('textbox')).toBeNull();
});

test('a wrong port and a wrong subscription address are refused', async () => {
  await show();
  await change('Port', '443');
  await change('Subscription address', 'https://example.com/sub');
  await click('Save');
  expect(await screen.findByText(/80 and 443 need/)).toBeInTheDocument();
  expect(screen.getByText('It must end with /api/sub.')).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
});

test('tokens are hidden, and a deleted test service is not shown as None', async () => {
  stored.TELEGRAM_API_TOKEN = 'secret';
  stored.TEST_SERVICE_ID = '9';
  await show('/settings?tab=telegram');
  expect(await field('Bot token')).toHaveAttribute('type', 'password');
  expect(screen.getByLabelText('Test service')).toHaveDisplayValue('#9');
});

test('the restart asks first, then waits', async () => {
  await show();
  await click('Restart server');
  expect(post).not.toHaveBeenCalled();
  await click('Restart');
  expect(post).toHaveBeenCalledWith('restart');
  expect(await screen.findByRole('button', { name: /Restarting, \d+ seconds/ })).toBeDisabled();
});

describe('invite friends', () => {
  const open = async () => {
    await show('/settings?tab=invite');
    await screen.findByText('Reward levels');
  };

  test('unsaved values stay in another tab, and leaving the page asks', async () => {
    await open();
    await change('Label of the share', 'Invite');
    await tab('Basic');
    await field('Port');
    await tab('Invite Friends');
    expect(await field('Label of the share')).toHaveValue('Invite');
    expect(screen.queryByText('Leave without saving?')).toBeNull();

    await userEvent.click(screen.getByText('Orders page'));
    expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();
    await click('Cancel');
    expect(screen.queryByRole('heading', { name: 'Orders' })).toBeNull();
    await userEvent.click(screen.getByText('Orders page'));
    await click('Leave');
    expect(await screen.findByRole('heading', { name: 'Orders' })).toBeInTheDocument();
  });

  test('levels are added, removed and checked before they are saved', async () => {
    await open();
    await click('Add level');
    const counts = () => screen.getAllByLabelText('Rewarded friends so far');
    expect(counts().map(({ value }) => value)).toEqual(['0', '10', '11']);
    fireEvent.change(counts()[2], { target: { value: '4' } });
    await click('Save');
    expect(await screen.findByText('Level 3: enter more friends than level 2 has.')).toHaveFocus();
    expect(put).not.toHaveBeenCalled();
    await click('Remove level 1');
    await click('Remove level 2');
    expect(await save(put)).toEqual({
      ...INVITE,
      levels: [{ from_count: 0, points: 9, pay_on: 'purchase' }]
    });
  });
});

test('the days of the activity log are 0 or 7 to 3650', async () => {
  await show('/settings?tab=activity');
  for (const value of ['5', '4000', '']) {
    await change('Keep bot activity', value);
    await click('Save');
    expect(await screen.findByText('Must be 0, or 7 to 3650.')).toBeInTheDocument();
  }
  expect(put).not.toHaveBeenCalled();
  await change('Keep bot activity', '0');
  expect(await save(put)).toEqual({ bot_days: 0, event_days: 730 });
});

test('a payment account opens from its list, and an emptied bonus is saved as nothing', async () => {
  await show('/settings?tab=commerce');
  await userEvent.click(await screen.findByRole('link', { name: 'Mellat' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Edit' }));
  await change('Card number', '1111 2222 3333 444');
  await change('Bonus percent', '');
  await click('Save');
  expect(await screen.findByText('A card number has exactly 16 digits.')).toBeInTheDocument();
  await change('Card number', '۱۱۱۱ 2222 3333 4445');
  const saved = await save(put);
  expect(saved).toMatchObject({
    card_number: '1111222233334445',
    bonus_percent: null,
    bonus_threshold: 1000
  });
});

test('a service that is off for sale can be the free test', async () => {
  await show('/settings?tab=telegram');
  await screen.findByRole('option', { name: 'Hidden plan, Disabled' });
  await userEvent.selectOptions(await field('Test service'), '8');
  expect((await save()).settings.TEST_SERVICE_ID).toBe(8);
});

test('automatic renewal has its own tab, which saves only the switch and asks no restart', async () => {
  await show();
  await field('Port');
  await tab('Automatic renewal');
  expect(await field('Automatic renewal')).toHaveDisplayValue('Off');
  expect(screen.queryByText(/then restart the server/)).not.toBeVisible();
  await change('Automatic renewal', '1');
  expect(await save()).toEqual({ settings: { AUTO_RENEW_ENABLED: 1 } });
  // the whole toast text: it must not ask for a restart
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Saved.', expect.anything()));
  expect(toast).toHaveBeenCalledTimes(1);
});

test('automatic renewal is off unless 1 is stored', async () => {
  for (const value of [undefined, '0', '', 'None', 'True']) {
    stored.AUTO_RENEW_ENABLED = value;
    const { unmount } = renderTab();
    expect(await field('Automatic renewal')).toHaveDisplayValue('Off');
    unmount();
  }
  stored.AUTO_RENEW_ENABLED = '1';
  renderTab();
  expect(await field('Automatic renewal')).toHaveDisplayValue('On');
});

test('the Telegram Bot tab leaves automatic renewal alone', async () => {
  stored.AUTO_RENEW_ENABLED = '1';
  await show('/settings?tab=telegram');
  await field('Channel$');
  expect((await save()).settings).toEqual({ TELEGRAM_CHANNEL: 'old_channel' });
});
