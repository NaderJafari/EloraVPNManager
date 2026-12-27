import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HttpService from 'components/httpService';
import { ADMIN, OWNER, refused, renderWithStore, signIn } from 'testUtils';
import { Route, Routes } from 'react-router-dom';
import Admins, { AdminActivity } from '.';
import Admin from './details';
import { ACTIONS, activityText } from './activityText';
import { statusOf } from './list';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));
jest.setTimeout(20000);

const PASSWORD = 'Xk7-temporary';
let get, post, put, remove;

beforeEach(() => {
  window.appConfig = { BASE_PREFIX: 'elora' };
  window.matchMedia = () => ({ matches: true, addListener() {}, removeListener() {} });
  signIn();
  get = jest.fn((url) =>
    Promise.resolve({
      data:
        url === 'admins/activity'
          ? {
              activity: [
                {
                  id: 9,
                  created_at: '2026-12-25T08:00:00',
                  actor: 'sara',
                  target: 'reza',
                  action: 'admin_disabled',
                  details: null,
                  ip: '10.0.0.7'
                }
              ],
              total: 1
            }
          : { 'admins/1': OWNER, 'admins/2': ADMIN }[url] || { admins: [OWNER, ADMIN], total: 2 }
    })
  );
  post = jest.fn().mockResolvedValue({ data: { admin: ADMIN, temporary_password: PASSWORD } });
  put = jest.fn().mockResolvedValue({ data: ADMIN });
  remove = jest.fn().mockResolvedValue({ data: ADMIN });
  HttpService.mockReturnValue({ get, post, put, delete: remove });
});

const show = async (path) => {
  renderWithStore(
    <Routes>
      <Route path="/admins" element={<Admins />} />
      <Route path="/admins/activity" element={<AdminActivity />} />
      <Route path="/admins/:id" element={<Admin />} />
    </Routes>,
    { me: OWNER, path }
  );
  await screen.findByRole('heading', { level: 1 });
};
const press = async (name) => {
  const buttons = await screen.findAllByRole('button', { name });
  await userEvent.click(buttons[buttons.length - 1]);
};
const type = async (label, text) => userEvent.type(await screen.findByLabelText(label), text);

test('the status that matters most is shown', () => {
  const changing = { ...ADMIN, must_change_password: true };
  expect(statusOf({ ...changing, enable: false })[0]).toBe('Disabled');
  expect(statusOf(changing)[0]).toBe('Must change password');
  expect(statusOf(ADMIN)[0]).toBe('Active');
});

test('a new admin gets a temporary password that only Done closes', async () => {
  await show('/admins');
  await press('Add an admin');
  await type(/^Username/, 'reza');
  await type('Your password', 'secret');
  await press('Add admin');
  expect(await screen.findByText(PASSWORD)).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith('admins/', {
    username: 'reza',
    role: 'admin',
    full_name: '',
    email_address: '',
    phone_number: '',
    current_password: 'secret'
  });
  await userEvent.keyboard('{Escape}');
  expect(screen.getByText(PASSWORD)).toBeInTheDocument();
  await press('Done');
  await waitFor(() => expect(screen.queryByText(PASSWORD)).toBeNull());
});

test('a wrong password keeps the form and what was typed', async () => {
  post.mockRejectedValue(refused(400, 'Your current password is wrong'));
  await show('/admins');
  await press('Add an admin');
  await type(/^Username/, 'reza');
  await type('Your password', 'typo');
  await press('Add admin');
  expect(await screen.findByText('Your current password is wrong')).toBeInTheDocument();
  expect(screen.getByLabelText(/^Username/)).toHaveValue('reza');
});

test('the own record cannot be disabled, reset or given another role', async () => {
  await show('/admins/1');
  expect(screen.queryByRole('button', { name: 'Disable' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Reset password' })).toBeNull();
  await press('Edit');
  expect(await screen.findByLabelText('Name')).toHaveValue('Sara K.');
  expect(screen.queryByLabelText(/^Role/)).toBeNull();
});

test('a new name needs no password, a new role does', async () => {
  await show('/admins/2');
  await press('Edit');
  expect(screen.queryByLabelText('Your password')).toBeNull();
  await type('Phone', '0912');
  await press('Save');
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('admins/2', {
      full_name: 'Reza M.',
      email_address: '',
      phone_number: '0912'
    })
  );
  await waitFor(() => expect(screen.queryByLabelText('Phone')).toBeNull());

  put.mockClear();
  await press('Edit');
  await userEvent.selectOptions(await screen.findByLabelText(/^Role/), 'owner');
  await press('Save');
  expect(await screen.findByText('Enter your password')).toBeInTheDocument();
  expect(put).not.toHaveBeenCalled();
  await type(/^Your password/, 'secret');
  await press('Save');
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith(
      'admins/2',
      expect.objectContaining({ role: 'owner', current_password: 'secret' })
    )
  );
});

test('disabling asks first', async () => {
  await show('/admins/2');
  await press('Disable');
  expect(put).not.toHaveBeenCalled();
  await press('Disable');
  await waitFor(() => expect(put).toHaveBeenCalledWith('admins/2', { enable: false }));
});

test('a reset shows the new temporary password', async () => {
  await show('/admins/2');
  await press('Reset password');
  await type('Your password', 'secret');
  await press('Reset password');
  expect(await screen.findByText(PASSWORD)).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith('admins/2/reset-password', { current_password: 'secret' });
});

test('the activity page says who did what', async () => {
  await show('/admins/activity');
  expect(await screen.findByText(/disabled/)).toHaveTextContent(/sara\W* disabled \W*reza/);
  expect(screen.getByText('10.0.0.7')).toBeInTheDocument();
});

// without the invisible marks around names
const sentence = (row) => activityText(row).replace(/[\u2066-\u2069]/g, '');

test('every action has a sentence', () => {
  const names = `sign_in sign_in_throttled admin_created admin_edited role_changed admin_enabled
    admin_disabled password_changed password_reset signed_out_everywhere telegram_linked
    telegram_unlinked settings_changed payment_account_created payment_account_edited
    payment_account_deleted order_edited first_owner_created owner_recovered`.split(/\s+/);
  expect(Object.keys(ACTIONS).sort()).toEqual([...names].sort());
  names.forEach((action) => {
    const text = sentence({ action, actor: 'sara', target: 'reza', details: null });
    expect(text).not.toMatch(/undefined|null|_/);
  });
  expect(sentence({ action: 'moon_landing', actor: 'sara' })).toBe('sara: moon_landing');
});

test('the sentences carry what changed', () => {
  const text = (action, details, more) =>
    sentence({ action, actor: 'sara', target: null, details, ...more });
  expect(text('role_changed', { old: 'admin', new: 'owner' }, { target: 'reza' })).toBe(
    'sara changed the role of reza from admin to owner'
  );
  expect(
    text('payment_account_edited', {
      payment_account_id: 3,
      card_number: { old: '6037', new: '5022' }
    })
  ).toBe('sara edited bank account #3 (card number: 6037 to 5022)');
  expect(text('order_edited', { order_id: 8, total: { old: 5, new: null } })).toBe(
    'sara edited order #8 (total: 5 to empty)'
  );
  expect(text('settings_changed', { keys: ['TELEGRAM_API_TOKEN'] })).toBe(
    'sara changed settings: TELEGRAM_API_TOKEN'
  );
  expect(text('sign_in_throttled', null, { actor: null })).toBe(
    'Too many failed sign-ins with an unknown username'
  );
  expect(text('settings_changed', { keys: ['A'], telegram_id: 7 }, { actor: null })).toBe(
    'Telegram account 7 changed settings: A'
  );
  expect(text('admin_edited', { full_name: { old: null, new: 'S' } }, { target: 'sara' })).toBe(
    'sara edited their own details (full name: empty to S)'
  );
});
