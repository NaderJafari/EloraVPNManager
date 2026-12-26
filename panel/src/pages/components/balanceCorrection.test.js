import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HttpService from 'components/httpService';
import { canCancelOrder } from 'pages/orders/rules';
import { signedAmount } from 'pages/transactions/TransactionForm';
import { CancelOrder } from './BalanceCorrection';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

test('shows the balance after, needs a reason, and sends it once', async () => {
  const get = jest.fn().mockResolvedValue({
    data: { change: 100000, balance: -30000, recent_adjustments: [] }
  });
  const post = jest.fn().mockResolvedValue({ data: { id: 7, status: 'CANCELED' } });
  HttpService.mockReturnValue({ get, post });
  const onClose = jest.fn();
  render(<CancelOrder id={7} onClose={onClose} />);

  expect(await screen.findByText('70,000')).toBeInTheDocument();
  expect(get.mock.calls[0][0]).toBe('orders/7/cancel-preview');
  const submit = screen.getByRole('button', { name: 'Cancel this order' });
  await userEvent.click(submit);
  expect(await screen.findByText('Write at least 3 letters.')).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
  await userEvent.type(screen.getByRole('textbox'), 'no stock');
  await userEvent.click(submit);

  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith('orders/7/cancel', { reason: 'no stock' });
});

test('only undelivered orders can be canceled, and a debit is negative', () => {
  expect(
    ['OPEN', 'PENDING', 'PAID', 'COMPLETED', 'CANCELED'].filter((status) =>
      canCancelOrder({ status })
    )
  ).toEqual(['OPEN', 'PENDING', 'PAID']);
  expect(canCancelOrder(null)).toBe(false);
  expect(signedAmount({ kind: 'DEBIT', amount: '500' })).toBe(-500);
  expect(signedAmount({ kind: 'CREDIT', amount: '500' })).toBe(500);
});
