import { render, screen } from '@testing-library/react';
import { Contact } from './CustomerField';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

test('the username opens the chat, and the chat ID is shown with and without one', () => {
  const user = { id: 7, telegram_username: 'ali_v', telegram_chat_id: 555 };
  const { container, rerender } = render(<Contact user={user} />);
  expect(screen.getByRole('link', { name: '@ali_v' })).toHaveAttribute(
    'href',
    'https://t.me/ali_v'
  );
  expect(container).toHaveTextContent('Chat ID 555');
  rerender(<Contact user={{ ...user, telegram_username: null }} />);
  expect(screen.queryByRole('link')).toBeNull();
  expect(container).toHaveTextContent('Chat ID 555 · #7');
});
