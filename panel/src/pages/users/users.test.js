import { screen } from '@testing-library/react';
import HttpService from 'components/httpService';
import { Route, Routes } from 'react-router-dom';
import { OWNER, renderWithStore } from 'testUtils';
import Customer from './details';
import { userRequest } from './UserForm';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const FORM = {
  username: ' ali ',
  first_name: 'Ali',
  last_name: '',
  password: '',
  telegram_chat_id: '',
  telegram_username: '@ali_v',
  phone_number: '۰۹۱۲',
  enable: true,
  banned: false,
  force_join_channel: false
};

test('empty contact fields are sent as nothing, because two customers may not share one', () => {
  expect(userRequest(FORM)).toMatchObject({
    username: 'ali',
    last_name: null,
    password: null,
    telegram_chat_id: null,
    telegram_username: 'ali_v',
    phone_number: '0912'
  });
  expect(userRequest({ ...FORM, telegram_username: '@' }).telegram_username).toBeNull();
});

test('editing keeps the description and never sends a password', () => {
  const body = userRequest({ ...FORM, password: 'typed' }, { id: 7, description: 'VIP' });
  expect(body).toMatchObject({ id: 7, description: 'VIP' });
  expect(body).not.toHaveProperty('password');
});

test('the customer page marks the services with automatic renewal', async () => {
  const service = { enable: true, data_limit: 0, used_traffic: 0, expired_at: null };
  const user = {
    id: 1,
    username: 'ali',
    created_at: '2026-05-01T00:00:00',
    balance: 0,
    accounts: [
      { ...service, id: 5, service_title: 'Renews', auto_renew_service_id: 3 },
      { ...service, id: 6, service_title: 'Ends', auto_renew_service_id: null }
    ]
  };
  HttpService.mockReturnValue({
    get: jest.fn((url) => Promise.resolve({ data: url === 'users/1' ? user : {} }))
  });
  renderWithStore(
    <Routes>
      <Route path="/users/:id" element={<Customer />} />
    </Routes>,
    { me: OWNER, path: '/users/1' }
  );
  const row = (title) => screen.getByRole('link', { name: title }).closest('tr');
  await screen.findByRole('link', { name: 'Renews' });
  expect(row('Renews').textContent).toContain('Automatic renewal');
  expect(row('Ends').textContent).not.toContain('Automatic renewal');
});
