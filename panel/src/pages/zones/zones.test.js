import { waysOf } from './details';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

test('a zone shows each config, and also hosts and inbounds that have none', () => {
  const [a, b, c] = [
    { id: 1, host_zone_id: 7 },
    { id: 2, host_zone_id: 7 },
    { id: 3, host_zone_id: 8 }
  ];
  const [i, j, k] = [
    { id: 10, host_id: 1 },
    { id: 11, host_id: 1 },
    { id: 12, host_id: 3 }
  ];
  const [x, y] = [
    { id: 20, inbound_id: 10 },
    { id: 21, inbound_id: 10 }
  ];
  expect(waysOf(7, { hosts: [a, b, c], inbounds: [i, j, k], configs: [x, y] })).toEqual([
    { host: a, inbound: i, config: x },
    { host: a, inbound: i, config: y },
    { host: a, inbound: j },
    { host: b }
  ]);
});
