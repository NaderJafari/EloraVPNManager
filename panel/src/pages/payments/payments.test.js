import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HttpService from 'components/httpService';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Payments from '.';
import Payment from './details';
import { decision, sameAmount, topupBonus, verifyState, waitsForApproval } from './rules';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));
jest.setTimeout(20000);

const TOPUP = {
  id: 5,
  user_id: 7,
  user: { id: 7, first_name: 'Ali', balance: 1000 },
  order_id: null,
  payment_account_id: 2,
  payment_account: { id: 2, bank_name: 'Mellat', card_number: '1111222233334444' },
  paid_at: '2026-05-01T10:00:00',
  created_at: '2026-05-01T10:00:00',
  modified_at: '2026-05-01T10:00:00',
  status: 'PENDING',
  method: 'MONEY_ORDER',
  total: 0,
  submitted_amount: 500000,
  verify: true,
  verified_by: null
};

const server = (payment) => {
  const get = jest.fn((url) =>
    Promise.resolve({
      data:
        url === 'payments/5'
          ? payment
          : { payments: [], transactions: [], payment_accounts: [], total: 0 }
    })
  );
  const put = jest.fn().mockResolvedValue({ data: {} });
  const patch = jest.fn().mockResolvedValue({ data: { verified_by: 'ann' } });
  HttpService.mockReturnValue({ get, put, patch });
  return { get, put, patch };
};

const open = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/payments" element={<Payments />} />
        <Route path="/payments/:id" element={<Payment />} />
      </Routes>
    </MemoryRouter>
  );
const press = async (name, last = false) => {
  await screen.findAllByRole('button', { name });
  const buttons = screen.getAllByRole('button', { name });
  await userEvent.click(buttons[last ? buttons.length - 1 : 0]);
};

test('a bot top-up nobody looked at is not shown as verified or as 0', () => {
  expect(verifyState(TOPUP).text).toBe('Not confirmed');
  expect(verifyState({ ...TOPUP, status: 'PAID' }).text).toBe('Verified');
  // rejected: verify stays on in the database, but nobody confirmed the money
  expect(verifyState({ ...TOPUP, status: 'CANCELED' }).text).toBe('Not confirmed');
  expect(verifyState({ ...TOPUP, verify: false }).text).toBe('Unverified');
  expect(waitsForApproval(TOPUP)).toBe(true);
  expect(waitsForApproval({ ...TOPUP, status: 'PAID', total: 400000 })).toBe(false);
});

test('a payment says who approved or rejected it, also after it is reversed', () => {
  const topup = { verify: true, verified_by: null, reviewed_by: 'sara' };
  const rejected = { text: 'Rejected by {name}', name: 'sara' };
  const approved = { text: 'Approved by {name}', name: 'sara' };
  expect(verifyState({ ...topup, status: 'CANCELED' })).toEqual(rejected);
  expect(verifyState({ ...topup, status: 'PAID' })).toEqual(approved);
  const reversed = { ...topup, status: 'CANCELED', reversed: true };
  expect(verifyState(reversed)).toEqual({ ...approved, sub: 'Reversed' });
  // nobody is saved as the one who approved it, so there is no name to show
  expect(verifyState({ ...reversed, reviewed_by: null }).text).toBe('Not confirmed');
});

test('a bonus needs more than the threshold, and is rounded down', () => {
  const account = { bonus_threshold: 100, bonus_percent: 10 };
  expect(topupBonus(100, account)).toBe(0);
  expect(topupBonus(119, account)).toBe(11);
  expect(topupBonus(119, { bonus_threshold: null, bonus_percent: 10 })).toBe(0);
  expect(topupBonus(119, null)).toBe(0);
});

test('the same amount counts only within a day and never matches itself', () => {
  const at = (id, created_at, more) => ({ ...TOPUP, id, created_at, ...more });
  expect(sameAmount(TOPUP, [TOPUP])).toBeUndefined();
  expect(sameAmount(TOPUP, [at(6, '2026-05-02T09:00:00')]).id).toBe(6);
  expect(sameAmount(TOPUP, [at(6, '2026-05-02T11:00:00')])).toBeUndefined();
  const approved = at(6, '2026-05-01T09:00:00', { submitted_amount: null, total: 500000 });
  expect(sameAmount(TOPUP, [approved]).id).toBe(6);
});

test('filters are in the address and stay until they are cleared', async () => {
  const { get } = server(TOPUP);
  open('/payments?user_id=7&status=PENDING&verify=false');
  const last = () => get.mock.calls.filter(([url]) => url === 'payments').pop()[1].params;
  await waitFor(() =>
    expect(last()).toMatchObject({ verify: 'false', user_id: '7', status: 'PENDING' })
  );
  await press('Clear filters');
  await waitFor(() => expect(last().verify ?? null).toBeNull());
  expect(last().user_id ?? null).toBeNull();
  expect(last().status).toBe('PENDING');
});

test('approving sends the confirmed amount and keeps everything else', async () => {
  const { put } = server(TOPUP);
  open('/payments/5');
  await press('Use the amount sent');
  await press('Approve');
  await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
  expect(put).toHaveBeenCalledWith('payments/5', decision(TOPUP, 'PAID', 500000));
  expect(put.mock.calls[0][1]).toMatchObject({ user_id: 7, payment_account_id: 2, verify: true });
});

test('rejecting asks first', async () => {
  const { put } = server(TOPUP);
  open('/payments/5');
  await press('Reject');
  expect(put).not.toHaveBeenCalled();
  await press('Reject top-up');
  await waitFor(() =>
    expect(put).toHaveBeenCalledWith('payments/5', decision(TOPUP, 'CANCELED', 0))
  );
});

test.each([
  ['Mark verified', TOPUP, true],
  ['Remove verification', { ...TOPUP, status: 'PAID', verified_by: 'admin' }, false]
])('%s asks before it saves', async (action, payment, verify) => {
  const { patch } = server(payment);
  open('/payments/5');
  await press(action);
  expect(patch).not.toHaveBeenCalled();
  await press(action, true);
  await waitFor(() => expect(patch).toHaveBeenCalledWith('payments/5/verify', { verify }));
});

test('a payment shows the card that was paid', async () => {
  server(TOPUP);
  open('/payments/5');
  expect(await screen.findByText(/1111222233334444/)).toBeInTheDocument();
});
