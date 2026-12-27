import { render, screen } from '@testing-library/react';
import HttpService from 'components/httpService';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { renderWithStore } from 'testUtils';
import Notification from './details';
import NotificationForm from './NotificationForm';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

test('the stored message is shown through the Telegram HTML sanitizer', async () => {
  const row = {
    id: 4,
    user_id: 7,
    type: 'GENERAL',
    status: 'SENT',
    message: 'Hi <b>there</b><script>alert(1)</script>',
    created_at: '2026-05-01T10:00:00'
  };
  const get = jest.fn((url) =>
    Promise.resolve({ data: url === 'notifications' ? { notifications: [row], total: 1 } : {} })
  );
  HttpService.mockReturnValue({ get });
  const { container } = render(
    <MemoryRouter initialEntries={['/notifications/4?of=7']}>
      <Routes>
        <Route path="/notifications/:id" element={<Notification />} />
      </Routes>
    </MemoryRouter>
  );
  expect((await screen.findByText('there')).tagName).toBe('B');
  expect(container.querySelector('script')).toBeNull();
});

test('a message from the page of a customer waits until it is approved', () => {
  HttpService.mockReturnValue({ get: () => Promise.resolve({ data: {} }) });
  const customer = { id: 7, full_name: 'Sara K.', accounts: [] };
  const { unmount } = renderWithStore(<NotificationForm customer={customer} onClose={jest.fn()} />);
  expect(screen.getByRole('checkbox', { name: /Approve and send/ })).not.toBeChecked();
  expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  unmount();
  renderWithStore(<NotificationForm onClose={jest.fn()} />);
  expect(screen.getByRole('checkbox', { name: /Approve and send/ })).toBeChecked();
  expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
});
