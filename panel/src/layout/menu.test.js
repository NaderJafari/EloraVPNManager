import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ADMIN, renderWithStore } from 'testUtils';
import { Menu } from './index';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('pages/waiting/useWork', () => ({ __esModule: true, default: () => ({}) }));
jest.mock('hooks/useMe', () => ({ __esModule: true, default: () => ({ role: 'owner' }) }));

const show = (current) =>
  renderWithStore(<Menu current={current} onHide={() => {}} />, { me: ADMIN });
const link = (name) => screen.queryByRole('link', { name });
const heading = (name) => screen.getByRole('button', { name });

test('headings are closed until pressed, one is open at a time', async () => {
  show('dashboard');
  expect(link('Dashboard')).toBeInTheDocument();
  expect(link('Users')).toBeNull();
  await userEvent.click(heading('Customers'));
  expect(link('Users')).toBeInTheDocument();
  await userEvent.click(heading('Money'));
  expect(link('Orders')).toBeInTheDocument();
  expect(link('Users')).toBeNull();
  await userEvent.click(heading('Money'));
  expect(link('Orders')).toBeNull();
});

test('the heading of the open page is open', () => {
  show('orders');
  expect(link('Orders')).toHaveAttribute('aria-current', 'page');
  expect(link('Users')).toBeNull();
});
