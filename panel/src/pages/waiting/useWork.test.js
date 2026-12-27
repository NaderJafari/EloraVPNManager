import { render, screen } from '@testing-library/react';
import HttpService from 'components/httpService';
import useWork from './useWork';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const Total = () => {
  const { data, failed } = useWork(0, true);
  if (failed) return <p>failed</p>;
  return data ? <p>{data.total} waiting</p> : null;
};

test('counts with more paid orders than the server gives at once', async () => {
  // only the newest, on the last page, was paid for a new account that was never made
  const paid = Array.from({ length: 250 }, (_, index) => ({
    id: index + 1,
    status: 'PAID',
    account_id: index < 249 ? index + 1 : null,
    account: index < 249 ? { enable: true } : null,
    created_at: '2026-01-01T00:00:00',
    modified_at: '2026-01-01T00:00:00'
  }));
  const offsets = [];
  HttpService.mockReturnValue({
    get: (url, { params }) => {
      if (url === 'payments') return Promise.resolve({ data: { payments: [], total: 0 } });
      if (params.status !== 'PAID') return Promise.resolve({ data: { orders: [], total: 0 } });
      const { offset = 0, limit } = params;
      offsets.push(offset);
      // as the server does with an offset that is not a number
      if (!Number.isInteger(offset)) return Promise.reject({ response: { status: 422 } });
      return Promise.resolve({
        data: { orders: paid.slice(offset, offset + limit), total: paid.length }
      });
    }
  });

  render(<Total />);

  expect(await screen.findByText('1 waiting')).toBeInTheDocument();
  expect(offsets).toEqual([0, 100, 200]);
});
