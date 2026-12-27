import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HttpService from 'components/httpService';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { refused, savedToken } from 'testUtils';
import { setLanguage } from 'ui/i18n';
import Login from '.';

jest.mock('components/httpService', () => ({
  __esModule: true,
  default: jest.fn(),
  SESSION_ENDED: 'ended'
}));

let post;
beforeEach(() => {
  window.appConfig = { BASE_PREFIX: 'elora' };
  localStorage.clear();
  sessionStorage.clear();
  post = jest.fn().mockResolvedValue({ data: { access_token: 'fresh' } });
  HttpService.mockReturnValue({ post });
});

const show = (from) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: from && { from } }]}>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route path="start" element="the first page" />
        <Route path="orders" element="the orders" />
      </Routes>
    </MemoryRouter>
  );
const fill = async (username, password) => {
  await userEvent.type(screen.getByLabelText('Username'), username);
  await userEvent.type(screen.getByLabelText('Password'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
};

test('signs in with a trimmed name and Latin digits, and opens the first page', async () => {
  show();
  await fill(' boss ', 'pass۱۲۳');
  expect(await screen.findByText('the first page')).toBeInTheDocument();
  const [url, form] = post.mock.calls[0];
  expect(url).toBe('/admin/token');
  expect([form.get('username'), form.get('password')]).toEqual(['boss', 'pass123']);
  expect(savedToken()).toBe('fresh');
});

test('returns to the page that was asked for, but not to the root', async () => {
  const { unmount } = show({ pathname: '/orders' });
  await fill('boss', 'x');
  expect(await screen.findByText('the orders')).toBeInTheDocument();
  unmount();
  show({ pathname: '/' });
  await fill('boss', 'x');
  expect(await screen.findByText('the first page')).toBeInTheDocument();
});

test.each([
  [refused(401, 'Incorrect username'), 'The username or the password is wrong.'],
  [refused(404, 'gone'), 'The username or the password is wrong.'],
  [
    refused(429, 'Too many tries. Try again in 30 seconds.'),
    'Too many tries. Try again in 30 seconds.'
  ],
  [new Error('offline'), 'No connection to the server']
])('a refused sign-in says why and keeps the name', async (error, text) => {
  post.mockRejectedValue(error);
  show();
  await fill('boss', 'x');
  expect(await screen.findByText(text)).toBeInTheDocument();
  expect(screen.getByLabelText('Username')).toHaveValue('boss');
});

test('nothing is sent without a name and a password', async () => {
  show();
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Enter your username.')).toBeInTheDocument();
  expect(screen.getByText('Enter your password.')).toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
});

test('says when a session ended, until the next sign-in', async () => {
  sessionStorage.setItem('ended', 'yes');
  show();
  expect(screen.getByText(/Your session ended/)).toBeInTheDocument();
  await fill('boss', 'x');
  await waitFor(() => expect(sessionStorage.getItem('ended')).toBeNull());
});

test('the language is chosen before signing in', async () => {
  show();
  await userEvent.click(screen.getByRole('button', { name: 'فارسی' }));
  expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  act(() => setLanguage('en'));
});
