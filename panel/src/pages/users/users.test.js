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
