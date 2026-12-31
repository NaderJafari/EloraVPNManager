import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HttpService from 'components/httpService';
import { MemoryRouter } from 'react-router-dom';
import Users from './index';
import SettleDebt from './SettleDebt';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const USER = { id: 7, first_name: 'Ali', balance: -150 };
const PLAN = {
  debt: 190,
  without_order: 40,
  orders: [
    {
      order_id: 3,
      service_name: 'Gold',
      charged_at: '2026-04-10T12:00:00',
      price: 100,
      amount: 100
    },
    { order_id: 2, service_name: null, charged_at: '2026-03-10T12:00:00', price: 80, amount: 50 }
  ]
};

const serve = (plan, post = jest.fn().mockResolvedValue({ data: {} }), waiting = 0) => {
  const plans = [].concat(plan);
  const get = jest.fn((url) => {
    if (url.endsWith('/settlement'))
      return Promise.resolve({ data: plans.length > 1 ? plans.shift() : plans[0] });
    if (url === 'users')
      return Promise.resolve({ data: { users: [USER, { id: 8, balance: 0 }], total: 2 } });
    return Promise.resolve({ data: { payment_accounts: [], total: waiting } });
  });
  HttpService.mockReturnValue({ get, post });
  return post;
};

test('shows what will be recorded and sends exactly that', async () => {
  const post = serve(PLAN);
  const onClose = jest.fn();
  render(<SettleDebt user={USER} onClose={onClose} />);
  expect(await screen.findByText(/Gold/)).toBeInTheDocument();
  expect(screen.getByText('of 80')).toBeInTheDocument();
  expect(screen.getByText(/40 Toman of the debt is not from an order/)).toBeInTheDocument();
  userEvent.click(screen.getByRole('button', { name: 'Record the payments' }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith('users/7/settlement', {
    payment_account_id: null,
    method: 'MONEY_ORDER',
    orders: [
      { order_id: 3, amount: 100 },
      { order_id: 2, amount: 50 }
    ]
  });
});

test('a debt that changed meanwhile: the window stays, with the reason and the new amounts', async () => {
  const detail = 'The debt changed. Check the new amounts and confirm again';
  const post = serve(
    [PLAN, { debt: 77, without_order: 0, orders: [{ ...PLAN.orders[0], amount: 77 }] }],
    jest.fn().mockRejectedValue({ response: { status: 409, data: { detail } } })
  );
  const onClose = jest.fn();
  render(<SettleDebt user={USER} onClose={onClose} />);
  userEvent.click(await screen.findByRole('button', { name: 'Record the payments' }));
  expect(await screen.findByText('of 100')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('The debt changed');
  expect(onClose).not.toHaveBeenCalled();
  userEvent.click(screen.getByRole('button', { name: 'Record the payments' }));
  await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
  expect(post.mock.calls[1][1].orders).toEqual([{ order_id: 3, amount: 77 }]);
});

test('warns when a payment of the customer still waits for approval', async () => {
  serve(PLAN, undefined, 1);
  render(<SettleDebt user={USER} onClose={jest.fn()} />);
  expect(await screen.findByText(/still waits for approval/)).toBeInTheDocument();
});

test('without an unpaid order there is nothing to confirm', async () => {
  serve({ debt: 40, without_order: 40, orders: [] });
  render(<SettleDebt user={USER} onClose={jest.fn()} />);
  expect(await screen.findByText(/No unpaid order/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Record the payments' })).toBeDisabled();
});

test('the list has the button only for a customer in debt', async () => {
  serve(PLAN);
  render(
    <MemoryRouter>
      <Users />
    </MemoryRouter>
  );
  const buttons = await screen.findAllByRole('button', { name: 'Settle debt' });
  expect(buttons).toHaveLength(1);
  userEvent.click(buttons[0]);
  expect(await screen.findByText(/Gold/)).toBeInTheDocument();
});
