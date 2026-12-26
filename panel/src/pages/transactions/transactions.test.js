import { render, screen } from '@testing-library/react';
import HttpService from 'components/httpService';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Transaction from './details';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

test('a customer name in the description cannot run script', async () => {
  const data = {
    id: 3,
    type: 'PAYMENT',
    amount: 5000,
    // what escape_markdown left of a first name written with backslashes
    description: '<img src=x onerror=alert(1)\\> paid <code>7</code>\nthanks',
    created_at: '2026-05-01T10:00:00'
  };
  HttpService.mockReturnValue({ get: jest.fn().mockResolvedValue({ data }) });
  const { container } = render(
    <MemoryRouter initialEntries={['/transactions/3']}>
      <Routes>
        <Route path="/transactions/:id" element={<Transaction />} />
      </Routes>
    </MemoryRouter>
  );
  expect((await screen.findByText('7')).tagName).toBe('CODE');
  expect(container.querySelector('img')).toBeNull();
  expect(container.textContent).toContain('<img');
  expect(container.querySelector('br')).not.toBeNull();
});
