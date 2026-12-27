import dayjs from 'dayjs';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import HttpService from 'components/httpService';
import { OWNER, refused, renderWithStore, signIn } from 'testUtils';
import Inbound from './details';
import { usedBy } from './LinkForm';
import { accountsState, hostContact, inboundState, linkState } from './state';

jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));

const host = {
  id: 1,
  name: 'Germany',
  domain: 'de.example.com',
  enable: true,
  last_contact_at: '2026-12-24T10:00:00',
  last_error: null,
  inbounds_on: 1,
  accounts_off: null
};
const link = {
  id: 11,
  inbound_id: 3,
  remark: 'Fast',
  port: 443,
  domain: 'label',
  host: 'cdn.example.com',
  sni: 'sni.example.com',
  address: 'de.example.com',
  path: '/ws',
  pbk: '',
  sid: '',
  spx: '',
  alpns: ['h2'],
  enable: true,
  develop: false,
  network: 'ws',
  finger_print: 'chrome',
  security: 'tls',
  type: 'vless',
  pinned: true,
  preview: 'vless://sample@de.example.com:443#Fast',
  problem: null
};
const following = {
  ...Object.fromEntries(Object.keys(link).map((name) => [name, null])),
  id: 21,
  inbound_id: 3,
  enable: true,
  develop: false,
  pinned: false,
  preview: 'vless://sample@x-ui.example.com:8443#Main'
};
const defaults = {
  remark: 'Main',
  address: 'x-ui.example.com',
  port: 8443,
  security: 'tls',
  network: 'ws',
  sni: 'x-ui-sni.example.com',
  host: null,
  path: '/x-ui',
  finger_print: 'chrome',
  alpns: ['h2', 'http/1.1'],
  pbk: null,
  sid: null,
  internal_only: false,
  uses_path: true
};
const INBOUND = {
  id: 3,
  remark: 'Main',
  host_id: 1,
  host,
  key: 7,
  type: 'vless',
  protocol: 'vless',
  flow: null,
  enable: true,
  port: 8443,
  network: 'ws',
  security: 'tls',
  x_ui_state: 'ok',
  off_in_x_ui: false,
  missing_since: null,
  accounts_off: null,
  other_protocol: null,
  link_defaults: defaults,
  links: [link, following],
  created_at: '2026-12-01T10:00:00',
  modified_at: '2026-12-01T10:00:00'
};

let inbound, preview, get, post, put, remove;
beforeEach(() => {
  signIn();
  inbound = INBOUND;
  preview = { links: [] };
  get = jest.fn((url) =>
    Promise.resolve({
      data: { 'inbounds/3': inbound, 'inbound-links/switch': preview }[url] ?? {
        inbounds: [inbound],
        total: 1
      }
    })
  );
  post = jest.fn().mockResolvedValue({ data: {} });
  put = jest.fn().mockResolvedValue({ data: {} });
  remove = jest.fn().mockResolvedValue({ data: {} });
  HttpService.mockReturnValue({ get, post, put, delete: remove });
});
const show = async (open) => {
  renderWithStore(
    <Routes>
      <Route path="/inbounds" element={<h1>The list</h1>} />
      <Route path="/inbounds/:id" element={<Inbound />} />
    </Routes>,
    { me: OWNER, path: '/inbounds/3' }
  );
  await userEvent.click(await screen.findByRole('button', { name: open }));
};
const dialog = async (name) => within(await screen.findByRole('dialog', { name }));
const press = (name) => userEvent.click(screen.getByRole('button', { name }));

test('a new link sends an empty value for all that comes from x-ui', async () => {
  await show('New link');
  const form = await dialog('New link');
  expect(form.getByLabelText('Address')).toHaveAttribute(
    'placeholder',
    expect.stringContaining('x-ui.example.com')
  );
  await userEvent.click(form.getByRole('button', { name: 'Create link' }));
  await waitFor(() => expect(post).toHaveBeenCalled());
  const [url, body] = post.mock.calls[0];
  expect(url).toBe('inbound-links');
  expect(body).toMatchObject({
    inbound_id: 3,
    remark: '',
    port: '',
    security: null,
    network: null,
    finger_print: null,
    alpns: [],
    enable: true,
    pinned: false
  });
});

test('a field that is hidden keeps its saved value, also a wrong one', async () => {
  const sni = 'x'.repeat(200);
  inbound = { ...INBOUND, links: [{ ...following, sni }] };
  await show('Edit Main');
  const form = await dialog('Edit link');
  await userEvent.selectOptions(form.getByLabelText('Security'), 'None');
  expect(form.queryByLabelText('SNI')).not.toBeInTheDocument();
  await userEvent.click(form.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(put).toHaveBeenCalled());
  expect(put.mock.calls[0]).toEqual([
    'inbound-links/21',
    expect.objectContaining({ security: 'none', sni, pinned: false })
  ]);
});

test('a link with fixed values keeps all of them', async () => {
  await show('Edit Fast');
  const form = await dialog('Edit link');
  fireEvent.change(form.getByLabelText('Path'), { target: { value: '/new' } });
  await userEvent.click(form.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(put).toHaveBeenCalled());
  const { problem, preview: sample, ...values } = link;
  expect(put.mock.calls[0]).toEqual(['inbound-links/11', { ...values, path: '/new' }]);
});

test('a shared account is shown only after a second yes', async () => {
  inbound = { ...INBOUND, protocol: 'http', links: [{ ...following, enable: false }] };
  await show('Edit Main');
  const form = await dialog('Edit link');
  await userEvent.click(form.getByRole('checkbox', { name: 'Show to customers' }));
  const asks = refused(409, { code: 'shared_account', message: 'Everybody uses it.' });
  put.mockRejectedValueOnce(asks);
  await userEvent.click(form.getByRole('button', { name: 'Save' }));
  const question = await dialog('Show this link to customers?');
  expect(question.getByText('Everybody uses it.')).toBeInTheDocument();
  expect(put).toHaveBeenCalledTimes(1);
  await userEvent.click(question.getByRole('button', { name: 'Show the link' }));
  await waitFor(() => expect(put).toHaveBeenCalledTimes(2));
  expect(put.mock.calls[1][2]).toEqual({ params: { confirm_shared: true } });
});

test('a link is duplicated and deleted after a question', async () => {
  await show('Duplicate Fast');
  let question = await dialog(/^Make a duplicate/);
  await userEvent.click(question.getByRole('button', { name: 'Duplicate' }));
  await waitFor(() => expect(post).toHaveBeenCalledWith('inbound-links/11/copy'));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await press('Delete Fast');
  question = await dialog(/^Delete/);
  expect(remove).not.toHaveBeenCalled();
  await userEvent.click(question.getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(remove).toHaveBeenCalledWith('inbound-links/11'));
});

test('the switch sends only what was shown, and shows it again after a change', async () => {
  const one = {
    id: 11,
    name: 'Fast',
    inbound: 'Main',
    old: 'vless://a',
    new: 'vless://b',
    kept: {}
  };
  preview = { links: [one, { ...one, id: 12, new: null, problem: 'Broken' }] };
  await show('Switch Fast to x-ui');
  const box = await dialog('Switch links to x-ui');
  expect(await box.findByText('vless://b')).toBeInTheDocument();
  expect(box.getByText(/Stays as it is.*Broken/)).toBeInTheDocument();
  const reads = () => get.mock.calls.filter(([url]) => url === 'inbound-links/switch').length;
  expect(get).toHaveBeenCalledWith('inbound-links/switch', { params: { link_id: 11 } });
  expect(reads()).toBe(1);
  const send = /^Switch links: /;
  post.mockRejectedValueOnce(refused(409, 'Something changed. Check the links again.'));
  await userEvent.click(box.getByRole('button', { name: send }));
  expect(post).toHaveBeenCalledWith('inbound-links/switch', {
    links: [{ id: 11, new: 'vless://b' }]
  });
  await waitFor(() => expect(reads()).toBe(2));
  post.mockResolvedValueOnce({ data: { switched: 1 } });
  await waitFor(() => expect(box.getByRole('button', { name: send })).toBeEnabled());
  await userEvent.click(box.getByRole('button', { name: send }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

test('deleting asks again when the accounts could not be removed', async () => {
  await show('Delete');
  remove.mockRejectedValueOnce(refused(409, { code: 'accounts_not_removed', message: 'No.' }));
  const first = await dialog(/^Delete/);
  await userEvent.click(first.getByRole('button', { name: 'Delete' }));
  const second = await dialog(/from Elora only/);
  await userEvent.click(second.getByRole('checkbox'));
  await userEvent.click(second.getByRole('button', { name: 'Remove from Elora only' }));
  expect(await screen.findByText('The list')).toBeInTheDocument();
  expect(remove.mock.calls).toEqual([
    ['inbounds/3'],
    ['inbounds/3', { params: { elora_only: true } }]
  ]);
});

test('turning the accounts off in the form asks first', async () => {
  await show('Edit');
  const form = await dialog('Edit inbound');
  expect(form.queryByLabelText(/^x-ui id/)).not.toBeInTheDocument();
  await userEvent.click(form.getByRole('checkbox', { name: 'Accounts on' }));
  await userEvent.click(form.getByRole('button', { name: 'Save' }));
  const question = await dialog(/^Turn off the accounts/);
  expect(put).not.toHaveBeenCalled();
  await userEvent.click(question.getByRole('button', { name: 'Turn off' }));
  await waitFor(() => expect(put).toHaveBeenCalled());
  expect(put.mock.calls[0]).toEqual([
    'inbounds/3',
    { id: 3, host_id: 1, key: 7, type: 'vless', remark: 'Main', flow: null, enable: false }
  ]);
});

test('clients that x-ui kept are an error, and the question stays', async () => {
  await show('Delete clients');
  post.mockResolvedValueOnce({ data: { result: 'ERROR', message: 'x-ui said no' } });
  const question = await dialog(/^Delete all clients/);
  await userEvent.click(question.getByRole('button', { name: 'Delete all clients' }));
  await waitFor(() =>
    expect(question.getByRole('button', { name: 'Delete all clients' })).toBeEnabled()
  );
});

test('the fields of a link follow the inbound that is chosen', () => {
  const values = { inbound_id: 3, security: null, network: null };
  const fields = (change, more) =>
    usedBy({ ...values, ...more }, { inbound: { ...INBOUND, ...change }, inbounds: [] }).fields;
  expect(fields()).toEqual(['security', 'sni', 'finger_print', 'alpns', 'host', 'path']);
  expect(fields({}, { security: 'reality' })).not.toContain('alpns');
  expect(fields({}, { network: 'grpc' })).not.toContain('path');
  expect(fields({ protocol: 'tuic' })).toEqual(['sni', 'alpns']);
  // "http" is an old network too
  expect(fields({ network: 'http' })).toContain('security');
});

test('states in the order of what matters most', () => {
  const text = (change) => inboundState({ ...INBOUND, ...change }).text;
  const failed = { ...host, last_error: 'x-ui did not answer.' };
  expect(text({ host: { ...failed, enable: false }, x_ui_state: 'missing' })).toBe('Host is off');
  expect(text({ host: failed, x_ui_state: 'missing' })).toBe('Missing in x-ui');
  expect(text({ host: failed })).toBe('Not reached');
  expect(text({ x_ui_state: 'not_read' })).toBe('Not read yet');
  expect(inboundState({ ...INBOUND, type: 'trojan' }).note).toMatch(/Trojan.*VLESS/);
  expect(inboundState({ ...INBOUND, protocol: 'hysteria' }).note).toBe('');

  const accounts = (change) => accountsState({ ...INBOUND, ...change }).text;
  const off = { ...host, enable: false };
  expect(accounts({})).toBe('On');
  expect(accounts({ enable: false, accounts_off: 'pending' })).toBe('Turning off');
  expect(accounts({ enable: false })).toMatch(/may still work/);
  expect(accounts({ enable: false, accounts_off: 'done' })).toBe('Off');
  expect(accounts({ host: off, accounts_off: 'done' })).toBe('Off: host is off');

  const shown = (change, row = INBOUND) => linkState({ ...link, ...change }, row).text;
  const gone = { ...INBOUND, x_ui_state: 'missing', off_in_x_ui: true };
  expect(shown({})).toBe('Shown');
  expect(shown({ develop: true })).toBe('Test only');
  expect(shown({ problem: 'Broken' })).toBe('Not shown: has a problem');
  expect(shown({}, gone)).toBe('Shown');
  expect(shown({ pinned: false }, gone)).toBe('Not shown: off in x-ui');
});

test('last contact with a host', () => {
  const at = (minutes) =>
    hostContact({
      last_contact_at: dayjs().subtract(minutes, 'minute').toISOString().slice(0, -1)
    }).text;
  // the clocks differ a little
  expect(at(-2)).toBe('Just now');
  expect(at(5)).toMatch(/5.* min.* ago/);
  expect(hostContact({ last_contact_at: null })).toEqual({
    text: 'Never',
    failed: false,
    note: ''
  });
  expect(hostContact({ ...host, last_error: 'Wrong' })).toMatchObject({
    failed: true,
    note: 'Wrong'
  });
});
