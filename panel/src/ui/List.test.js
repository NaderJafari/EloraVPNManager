import { screen } from '@testing-library/react';
import HttpService from 'components/httpService';
import { refused, renderWithStore } from 'testUtils';
import { List } from './List';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const list = {
  path: '/campaigns',
  url: 'campaigns',
  name: 'campaigns',
  title: 'Campaigns',
  columns: [{ head: 'Name', cell: ({ id }) => `row ${id}` }]
};

afterEach(() => delete window.matchMedia);

test('a phone reads past 100 rows, though the server gives at most 100 at once', async () => {
  window.matchMedia = () => ({ matches: true });
  const all = Array.from({ length: 230 }, (_, i) => ({ id: i + 1 }));
  const get = jest.fn((url, { params: { offset, limit } }) =>
    limit > 100
      ? Promise.reject(refused(422, 'limit'))
      : Promise.resolve({
          data: { campaigns: all.slice(offset, offset + limit), total: all.length }
        })
  );
  HttpService.mockReturnValue({ get });
  renderWithStore(<List list={list} />, { path: '/campaigns?page=21' });
  expect(await screen.findByText('row 210')).toBeInTheDocument();
  expect(screen.getByText('row 1')).toBeInTheDocument();
  expect(screen.queryByText('row 211')).toBeNull();
  expect(get.mock.calls.map(([, { params }]) => [params.offset, params.limit])).toEqual([
    [0, 100],
    [100, 100],
    [200, 10]
  ]);
});
