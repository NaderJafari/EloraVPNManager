import { waysOf } from './details';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

test('a zone shows each link, and also hosts and inbounds that have none', () => {
  const [a, b, c] = [
    { id: 1, host_zone_id: 7 },
    { id: 2, host_zone_id: 7 },
    { id: 3, host_zone_id: 8 }
  ];
  const [x, y] = [{ id: 20 }, { id: 21 }];
  const [i, j, k] = [
    { id: 10, host_id: 1, links: [x, y] },
    { id: 11, host_id: 1, links: [] },
    { id: 12, host_id: 3, links: [] }
  ];
  expect(waysOf(7, { hosts: [a, b, c], inbounds: [i, j, k] })).toEqual([
    { host: a, inbound: i, link: x },
    { host: a, inbound: i, link: y },
    { host: a, inbound: j },
    { host: b }
  ]);
});
