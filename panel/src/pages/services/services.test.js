import { act, fireEvent, render, screen } from '@testing-library/react';
import HttpService from 'components/httpService';
import ServiceForm from './ServiceForm';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const service = {
  id: 1,
  name: 'Small',
  duration: 30,
  price: 1000,
  discount: 0,
  ip_limit: 0,
  data_limit: 500 * 1024 ** 2,
  host_zone_ids: [2],
  enable: true
};

test('the size changes only when it is edited', async () => {
  const put = jest.fn(() => Promise.resolve({ data: {} }));
  const get = () => Promise.resolve({ data: { host_zones: [{ id: 2, name: 'Germany' }] } });
  HttpService.mockReturnValue({ get, put });
  render(<ServiceForm service={service} onClose={() => {}} />);
  await act(async () => {});
  const save = async (label, value) => {
    fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value } });
    await act(async () => fireEvent.click(screen.getByText('Save')));
    return put.mock.calls.pop()[1];
  };
  expect(await save(/^Price/, '2000')).toMatchObject({
    price: 2000,
    data_limit: service.data_limit
  });
  expect((await save(/^Data/, '1.5')).data_limit).toBe(1.5 * 1024 ** 3);
});
