import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import HttpService from 'components/httpService';
import { OWNER, refused, renderWithStore, signIn } from 'testUtils';
import Hosts from '.';
import Host from './details';
import { changesOf, savedRow, withFound } from './Picker';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const CHECK = 'middleware/hosts/test-connection';
const VISION = 'xtls-rprx-vision';
const zones = [
  { id: 2, name: 'Germany' },
  { id: 3, name: 'France' }
];
const HOST = {
  id: 1,
  name: 'Old',
  domain: 'panel.example.com',
  port: 2053,
  username: 'admin',
  ip: null,
  link_address: null,
  api_path: '/s/panel/api',
  enable: true,
  master: true,
  type: 'X-UI-MHSANAEI',
  host_zone_id: 2,
  host_zone: zones[0],
  has_password: true,
  last_contact_at: null,
  last_error: null,
  inbounds_on: 2,
  accounts_off: null,
  created_at: '2026-05-01T10:00:00',
  modified_at: '2026-05-01T10:00:00'
};
const saved = (id, key, remark, more) => ({
  id,
  key,
  remark,
  type: 'vless',
  protocol: 'vless',
  network: 'tcp',
  security: 'reality',
  port: 8000 + key,
  flow: null,
  enable: true,
  accounts_off: null,
  x_ui_state: 'ok',
  host: HOST,
  links: [{ id: id + 100 }],
  ...more
});
const found = (key, remark, more) => ({
  key,
  remark,
  protocol: 'vless',
  port: 8000 + key,
  enable: true,
  network: 'tcp',
  security: 'reality',
  flow: VISION,
  can_flow: true,
  internal_only: false,
  available: true,
  ...more
});
const answer = (...inbounds) => ({
  data: { ok: true, steps: [{ key: 'inbounds', status: 'ok', message: 'x' }], inbounds }
});

let get, post, put, remove, host, inbounds, check;
beforeEach(() => {
  signIn();
  host = HOST;
  inbounds = [saved(1001, 1, 'Fast', { flow: VISION }), saved(1002, 2, 'Slow')];
  check = [];
  get = jest.fn((url) => {
    const answers = {
      hosts: { hosts: [host], total: 1 },
      'hosts/1': host,
      'host-zones': { host_zones: zones, total: 2 },
      inbounds: { inbounds, total: inbounds.length }
    };
    return Promise.resolve({ data: answers[url] ?? { total: 1240 } });
  });
  post = jest.fn((url) => Promise.resolve(url === CHECK ? check.shift() : { data: {} }));
  put = jest.fn().mockResolvedValue({ data: {} });
  remove = jest.fn().mockResolvedValue({ data: {} });
  HttpService.mockReturnValue({ get, post, put, delete: remove });
});

const show = async (path, open) => {
  renderWithStore(
    <Routes>
      <Route path="/hosts" element={<Hosts />} />
      <Route path="/hosts/:id" element={<Host />} />
    </Routes>,
    { me: OWNER, path }
  );
  await userEvent.click(await screen.findByRole('button', { name: open }));
};
const button = (name) => screen.getByRole('button', { name });
const press = (name) => userEvent.click(button(name));
const field = (name) => screen.getByLabelText(name);
const type = (label, value) => fireEvent.change(field(label), { target: { value } });
const tick = (name) => screen.getByRole('checkbox', { name });
const connect = async () => {
  await waitFor(() => expect(button('Connect')).toBeEnabled());
  await press('Connect');
  await waitFor(() => expect(button('Connect')).toBeEnabled());
};
const inQuestion = async (title) => within(await screen.findByRole('dialog', { name: title }));

test('a new host is saved with its ticked inbounds in one request', async () => {
  check = [
    answer(
      found(1, 'Fast'),
      found(2, ' ', { flow: null, can_flow: false }),
      found(3, 'Next', { available: false })
    )
  ];
  await show('/hosts', 'New host');
  type(/^Name/, 'New');
  await userEvent.selectOptions(field(/^Zone/), 'Germany');
  type(/^Panel address/, 'new.example.com');
  type(/^Port/, '2053');
  type('Username', 'admin');
  type('Password', 'typed');
  await connect();

  expect(tick('Next (VLESS 8003)')).toBeDisabled();
  await userEvent.click(tick('Fast (VLESS 8001)'));
  await userEvent.click(tick('VLESS 8002'));
  type('Name of Fast (VLESS 8001)', 'Germany fast');
  expect(screen.getByText(/1,240.* active accounts of zone/)).toBeInTheDocument();
  await press('Create host');

  await waitFor(() => expect(post).toHaveBeenCalledWith('hosts', expect.anything()));
  const body = post.mock.calls.find(([url]) => url === 'hosts')[1];
  expect(body).toMatchObject({
    name: 'New',
    host_zone_id: 2,
    domain: 'new.example.com',
    port: 2053,
    username: 'admin',
    password: 'typed',
    api_path: '/panel/api',
    inbounds: [
      { key: 1, remark: 'Germany fast', flow: VISION },
      { key: 2, remark: 'VLESS 8002', flow: null }
    ]
  });
  expect(body).not.toHaveProperty('sign_in');
});

test('an edit without a change in the inbounds sends none, and keeps the password', async () => {
  await show('/hosts/1', 'Edit');
  expect(await screen.findByText('2 of 2 selected')).toBeInTheDocument();
  expect(field('Password')).toHaveValue('');
  type(/^Name required/, 'New');
  await press('Save');
  await waitFor(() => expect(put).toHaveBeenCalled());
  const [url, body] = put.mock.calls[0];
  expect(url).toBe('hosts/1');
  expect(body).toMatchObject({ id: 1, name: 'New', password: '' });
  expect(body).not.toHaveProperty('inbounds');
  expect(body).not.toHaveProperty('removed_inbounds');
});

test('unticking asks, and an unreachable server leads to a second question', async () => {
  await show('/hosts/1', 'Edit');
  await userEvent.click(await screen.findByRole('checkbox', { name: 'Fast (VLESS 8001)' }));
  put.mockRejectedValueOnce(
    refused(409, { code: 'accounts_not_removed', message: 'No answer. Nothing was removed.' })
  );
  await press('Save');
  const first = await inQuestion(/^Remove .*Fast.* from this host/);
  expect(put).not.toHaveBeenCalled();
  await userEvent.click(first.getByRole('button', { name: 'Remove' }));

  const second = await inQuestion(/from Elora only/);
  expect(second.getByText('No answer. Nothing was removed.')).toBeInTheDocument();
  const only = second.getByRole('button', { name: 'Remove from Elora only' });
  expect(only).toBeDisabled();
  await userEvent.click(second.getByRole('checkbox'));
  await userEvent.click(only);
  await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
  expect(put.mock.calls[0][1]).toMatchObject({ removed_inbounds: [1001] });
  expect(put.mock.calls[0][1]).not.toHaveProperty('elora_only');
  expect(put.mock.calls[1][1]).toMatchObject({ removed_inbounds: [1001], elora_only: true });
});

test('a no to the question sends nothing and leaves the form open', async () => {
  await show('/hosts/1', 'Edit');
  await screen.findByText('2 of 2 selected');
  await userEvent.click(screen.getByRole('checkbox', { name: 'Host is on' }));
  await press('Save');
  const question = await inQuestion(/^Turn off/);
  expect(question.getByText(/Active accounts: .*1,240/)).toBeInTheDocument();
  await userEvent.click(question.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(button('Save')).toBeEnabled());
  expect(put).not.toHaveBeenCalled();
});

test('new inbounds are only saved with the connection they came from', async () => {
  check = [answer(found(1, 'a'), found(2, 'b'), found(4, 'Four'))];
  await show('/hosts/1', 'Edit');
  await screen.findByText('2 of 2 selected');
  await connect();
  await userEvent.click(tick('Four (VLESS 8004)'));
  type(/^Port/, '2054');
  await press('Save');
  expect(await screen.findByRole('alert')).toHaveTextContent('Connect again before you save');
  expect(put).not.toHaveBeenCalled();
});

test('a token needs no username, and another way to sign in needs its own password', async () => {
  await show('/hosts/1', 'Edit');
  await screen.findByText('2 of 2 selected');
  await press('API token');
  expect(screen.queryByLabelText('Username')).not.toBeInTheDocument();
  await press('Save');
  expect(await screen.findByText('Write the API token.')).toBeInTheDocument();
  type('API token', 'typed');
  await press('Save');
  await waitFor(() => expect(put).toHaveBeenCalled());
  expect(put.mock.calls[0][1]).toMatchObject({ username: 'api_token', password: 'typed' });
});

test('a copy is a new host that is off and names its sources', async () => {
  check = [answer(found(1, 'Fast'), found(2, 'Other', { port: 9 }))];
  await show('/hosts/1', 'Copy');
  type(/^Panel address/, 'two.example.com');
  type('Password', 'typed');
  await connect();
  expect(tick('Fast (VLESS 8001)')).toBeChecked();
  expect(tick('Other (VLESS 9)')).not.toBeChecked();
  await press('Create host');
  await waitFor(() => expect(post).toHaveBeenCalledWith('hosts', expect.anything()));
  const body = post.mock.calls.find(([url]) => url === 'hosts')[1];
  expect(body).toMatchObject({
    name: 'Old (copy)',
    enable: false,
    inbounds: [{ key: 1, remark: 'Fast', flow: VISION, copy_of: 1001 }]
  });
  expect(body).not.toHaveProperty('id');
  expect(body).not.toHaveProperty('copy_of');
});

test('a test lists every step, and says why it could not run', async () => {
  post.mockResolvedValueOnce({
    data: {
      steps: [
        { key: 'address', status: 'ok', message: 'de.example.com was found' },
        { key: 'port', status: 'fail', message: 'No answer on port 2053. A firewall may block it.' }
      ]
    }
  });
  await show('/hosts/1', 'Test connection');
  expect(await screen.findByText('Failed')).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith('middleware/hosts/1/test-connection', undefined, {
    quiet: true
  });
  post.mockRejectedValueOnce(refused(404, 'Host not found'));
  await press('Test again');
  expect(await screen.findByText('Host not found')).toBeInTheDocument();
});

test('a host that is turning off can be left alone, and one that may work can be turned off', async () => {
  host = { ...HOST, enable: false, accounts_off: 'pending' };
  await show('/hosts/1', 'Stop trying');
  expect(screen.queryByRole('button', { name: 'Turn off on the server' })).not.toBeInTheDocument();
  const question = await inQuestion(/^Stop trying/);
  await userEvent.click(question.getByRole('button', { name: 'Stop trying' }));
  await waitFor(() => expect(post).toHaveBeenCalledWith('middleware/hosts/1/stop-turning-off'));
});

test('what the admin ticked and typed survives another answer of x-ui', () => {
  const rows = [savedRow(inbounds[0])];
  const first = withFound(rows, [found(1, 'x'), found(2, 'Two'), found(3, 'Three')], []);
  const typed = first.map((row) =>
    row.id ? row : { ...row, ticked: true, touched: true, remark: `My ${row.remark}` }
  );
  const next = withFound(typed, [found(2, 'Two'), found(3, 'Three', { port: 1 })], []);
  const { added, edited, removed } = changesOf(next);
  // the third is another inbound now; the saved one is only missing, not removed
  expect(added.map(({ remark }) => remark)).toEqual(['My Two']);
  expect([edited, removed]).toEqual([[], []]);
  expect(next.find(({ id }) => id).missing).toBe(true);
});
