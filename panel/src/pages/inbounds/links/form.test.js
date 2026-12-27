import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Http from 'components/httpService/Http';
import Notification from 'components/toast';
import { following, inbound, link, linkDefaults, second, texts } from '../testing/data';
import { choose, click, field, fill, openLinks, openPage, reachable } from '../testing/page';
import { refused } from 'testUtils';

jest.mock('axios', () => ({}));
jest.mock('components/httpService', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('components/httpService/Http', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() }
}));
jest.mock('components/toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), danger: jest.fn() }
}));

test('a new link belongs to the open inbound, and the row counts it', async () => {
  const server = await openPage([inbound]);
  const created = { ...link, id: 12, remark: 'New', develop: true };
  server.post.mockImplementation(async () => {
    server.inbounds = [{ ...inbound, links: [link, created] }];
    return { data: created };
  });
  const dialog = await openLinks();
  await click('New link', within(dialog));
  await waitFor(() => expect(field('inbound_id')).toHaveValue('3'));
  // empty fields say what x-ui has now
  expect(field('remark')).toHaveAttribute('placeholder', 'From x-ui: Main');
  expect(field('port')).toHaveAttribute('placeholder', 'From x-ui: 8443');
  expect(field('host')).toHaveAttribute('placeholder', 'From x-ui: empty');
  expect(screen.getByText('From x-ui: tls')).toBeInTheDocument();
  expect(screen.getByText('From x-ui: h2, http/1.1')).toBeInTheDocument();
  for (const hidden of ['network', 'pbk', 'sid', 'spx'])
    expect(field(hidden)).not.toBeInTheDocument();
  fill('address', 'de.example.com');
  await click('Save');

  await waitFor(() => expect(server.post).toHaveBeenCalled());
  expect(server.post.mock.calls[0]).toEqual([
    'inbound-links',
    {
      remark: '',
      inbound_id: 3,
      port: '',
      domain: '',
      host: '',
      sni: '',
      address: 'de.example.com',
      path: '',
      pbk: '',
      sid: '',
      spx: '',
      alpns: [],
      enable: true,
      develop: false,
      network: null,
      finger_print: null,
      security: null,
      pinned: false
    }
  ]);
  expect(await within(dialog).findByText('New')).toBeInTheDocument();
  expect(screen.getByText('1 of 2 shown')).toBeInTheDocument();
});

const openForm = async (row, values) => {
  const server = await openPage([{ ...row, links: [{ ...following, ...values }] }]);
  server.put.mockResolvedValue({ data: following });
  const dialog = await openLinks();
  await click(`Edit ${values.remark || row.remark}`, within(dialog));
  await waitFor(() => expect(field('inbound_id')).toHaveValue('3'));
  return server;
};

test('only fields that the inbound uses are shown, and hidden values are kept', async () => {
  const defaults = { ...linkDefaults, security: 'none', network: 'grpc', uses_path: false };
  const row = { ...inbound, link_defaults: defaults };
  const { put } = await openForm(row, { sni: 'kept', path: '/kept', pbk: 'key', network: 'kcp' });
  for (const hidden of ['sni', 'finger_print', 'path', 'host', 'sid'])
    expect(field(hidden)).not.toBeInTheDocument();
  expect(field('pbk')).toHaveValue('key');
  expect(field('network')).toHaveValue('kcp');

  await choose('security', 'REALITY');
  expect(field('sni')).toHaveValue('kept');
  expect(screen.queryByText('From x-ui: h2, http/1.1')).not.toBeInTheDocument();
  await choose('network', 'ws');
  expect(field('path')).toHaveValue('/kept');
  await click('Save');
  await waitFor(() => expect(put).toHaveBeenCalled());
  expect(put.mock.calls[0][1]).toMatchObject({
    sni: 'kept',
    path: '/kept',
    security: 'reality',
    network: 'ws',
    finger_print: null
  });
});

test('a value goes back to x-ui when it is emptied', async () => {
  const { put } = await openForm(inbound, { port: 443, security: 'none', remark: 'Own' });
  fill('port', '');
  await choose('security', 'From x-ui: tls');
  await click('Save');
  await waitFor(() => expect(put).toHaveBeenCalled());
  expect(put.mock.calls[0][1]).toMatchObject({ port: '', security: null, remark: 'Own' });
});

test('an inbound that only its own server can reach, and a wrong port', async () => {
  const defaults = { ...linkDefaults, internal_only: true, address: null, port: null };
  const { put } = await openForm({ ...inbound, link_defaults: defaults }, {});
  expect(screen.getByText(/^This inbound listens only on its own server/)).toBeInTheDocument();
  fill('port', '70000');
  await click('Save');
  expect(await screen.findByText(/^Port must be a whole number/)).toBeInTheDocument();
  expect(put).not.toHaveBeenCalled();
});

test('before the first reading every field is shown', async () => {
  await openForm({ ...inbound, link_defaults: null }, {});
  expect(field('path')).toHaveAttribute('placeholder', 'From x-ui (not read yet)');
  expect(field('sni')).toBeInTheDocument();
});

// what `link_defaults` holds for a type with its own link format
const ownFormat = (network) => ({
  ...linkDefaults,
  network,
  security: ['hysteria', 'tuic', 'masque'].includes(network) ? 'tls' : 'none',
  path: null,
  uses_path: network === 'masque'
});
const CHANGING = ['security', 'network', 'sni', 'finger_print', 'alpns', 'host', 'path'];
// the list of ALPNs has only a label
const shownFields = () =>
  [...CHANGING, 'pbk', 'sid', 'spx'].filter(
    (name) => field(name) || document.querySelector(`label#${name}`)
  );

test.each([
  ['hysteria', ['sni', 'finger_print', 'alpns']],
  ['tuic', ['sni', 'alpns']],
  ['masque', ['sni', 'finger_print', 'alpns', 'path']],
  ['mtproto', []],
  ['wireguard', []],
  ['amneziawg', []],
  ['http', []],
  ['mixed', []]
])('%s: only the fields that count for its links', async (network, fields) => {
  // x-ui's own texts say something else; the old values are those of a VLESS link
  const row = { ...inbound, protocol: network, link_defaults: ownFormat(network) };
  const old = { security: 'none', network: 'ws', host: 'old', pbk: 'key', sid: 'id', spx: '/' };
  const { put } = await openForm(row, old);
  expect(shownFields()).toEqual(fields);
  for (const name of ['remark', 'address', 'port', 'domain']) expect(field(name)).toBeEnabled();
  if (fields.length) {
    expect(field('sni')).toHaveAttribute('placeholder', 'From x-ui: x-ui-sni.example.com');
    expect(screen.getByText('From x-ui: h2, http/1.1')).toBeInTheDocument();
  }
  expect(screen.queryAllByText("The customer's link has no name.")).toHaveLength(
    network === 'mtproto' ? 1 : 0
  );
  await click('Save');
  await waitFor(() => expect(put).toHaveBeenCalled());
  expect(put.mock.calls[0][1]).toMatchObject(old);
});

test('the fields follow the inbound that is chosen', async () => {
  await openPage([inbound, { ...second, protocol: 'tuic', link_defaults: ownFormat('tuic') }]);
  const dialog = await openLinks();
  await click('New link', within(dialog));
  await waitFor(() => expect(field('inbound_id')).toHaveValue('3'));
  expect(shownFields()).toEqual(['security', 'sni', 'finger_print', 'alpns', 'host', 'path']);
  await choose('inbound_id', 'Germany: Second');
  expect(shownFields()).toEqual(['sni', 'alpns']);
});

test('the list of inbounds has no types without links, except the one of the link', async () => {
  const tunnel = { ...second, protocol: 'tunnel', link_defaults: ownFormat('tunnel') };
  const tun = { ...tunnel, id: 5, remark: 'Third', protocol: 'tun' };
  await openPage([inbound, { ...tunnel, links: [{ ...following, inbound_id: 4 }] }, tun]);
  const options = async (id, button) => {
    await click(button, within(await openLinks(id)));
    await waitFor(() => expect(field('inbound_id')).toHaveValue(`${id}`));
    await userEvent.click(field('inbound_id').parentElement.querySelector('[role]'));
    const list = within(await screen.findByRole('listbox'));
    return list.getAllByRole('option').map(({ textContent }) => textContent);
  };
  expect(await options(4, 'Edit Second')).toEqual(['Germany: Main', 'Germany: Second']);
});

test('a wrong value in a field that is hidden now blocks nothing and is not sent', async () => {
  const tuic = { ...second, protocol: 'tuic', link_defaults: ownFormat('tuic') };
  const { put } = await openPage([{ ...inbound, links: [{ ...following, path: '/old' }] }, tuic]);
  put.mockResolvedValue({ data: following });
  await click('Edit Main', within(await openLinks()));
  await waitFor(() => expect(field('inbound_id')).toHaveValue('3'));
  fill('path', 'p'.repeat(401));
  fill('sni', 's'.repeat(129));
  await click('Save');
  expect(await screen.findByText('Path must be at most 400 characters')).toBeInTheDocument();
  await choose('inbound_id', 'Germany: Second');
  expect(field('path')).not.toBeInTheDocument();
  await click('Save');
  // still shown, so still checked
  expect(await screen.findByText('SNI must be at most 128 characters')).toBeInTheDocument();
  expect(put).not.toHaveBeenCalled();
  fill('sni', 'new.example.com');
  await click('Save');
  await waitFor(() => expect(put).toHaveBeenCalled());
  // the server clears what is not sent, so it gets the saved value
  expect(put.mock.calls[0][1]).toMatchObject({
    inbound_id: 4,
    path: '/old',
    sni: 'new.example.com'
  });
});

test('a VLESS inbound with the old network "http" is not one of type HTTP', async () => {
  await openForm({ ...inbound, link_defaults: { ...linkDefaults, network: 'http' } }, {});
  expect(shownFields()).toContain('security');
  expect(screen.queryByText(/^Everybody uses the same account/)).not.toBeInTheDocument();
});

test.each([
  ['wireguard', /^Most VPN apps do not read this link\. Customers need the WireGuard or AmneziaWG/],
  ['amneziawg', /^Most VPN apps do not read this link\. Customers need the WireGuard or AmneziaWG/],
  ['mixed', /^Everybody uses the same account\. The link starts hidden/]
])('%s: the form says what is special', async (protocol, text) => {
  await openForm({ ...inbound, protocol, link_defaults: ownFormat(protocol) }, {});
  expect(within(screen.getByRole('alert')).getByText(text)).toBeInTheDocument();
});

const QUESTION = 'Everybody uses the same account on this inbound.';
const shared = { ...inbound, protocol: 'http', link_defaults: ownFormat('http') };
const question = refused(409, { code: 'shared_account', message: QUESTION });

test('a shared account is shown only after a second yes', async () => {
  const { put } = await openForm(shared, { enable: false });
  put.mockRejectedValueOnce(question);
  fill('remark', 'Typed');
  await userEvent.click(field('enable'));
  await click('Save');
  expect(await screen.findByText(QUESTION)).toBeInTheDocument();
  expect(screen.getByRole('dialog')).toHaveAccessibleDescription(QUESTION);
  expect(Http.error).not.toHaveBeenCalled();
  await click('Cancel');
  await waitFor(() => expect(screen.queryByText(QUESTION)).not.toBeInTheDocument());
  expect(field('remark')).toHaveValue('Typed');
  expect(put).toHaveBeenCalledTimes(1);

  put.mockRejectedValueOnce(question);
  await click('Save');
  await screen.findByText(QUESTION);
  await click('Show the link');
  await waitFor(() => expect(Http.success).toHaveBeenCalled());
  const [first, second_, confirmed] = put.mock.calls;
  expect(first).toHaveLength(2);
  expect(second_).toEqual(first);
  expect(first[1]).toMatchObject({ remark: 'Typed', enable: true });
  expect(confirmed).toEqual([...first, { params: { confirm_shared: true } }]);
  await waitFor(() => expect(screen.queryByText(QUESTION)).not.toBeInTheDocument());
});

test('a new link asks too, and an error after the yes is shown over the form', async () => {
  const { post } = await openPage([{ ...shared, links: [] }]);
  const error = refused(400, 'No.');
  post.mockRejectedValueOnce(question).mockRejectedValueOnce(error);
  await click('New link', within(await openLinks()));
  await waitFor(() => expect(field('inbound_id')).toHaveValue('3'));
  await click('Save');
  await screen.findByText(QUESTION);
  await click('Show the link');
  await waitFor(() => expect(Http.error).toHaveBeenCalledWith(error));
  expect(post.mock.calls[1]).toEqual([...post.mock.calls[0], { params: { confirm_shared: true } }]);
  await waitFor(() => expect(screen.queryByText(QUESTION)).not.toBeInTheDocument());
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
});

const linkFields = {
  pinned: true,
  id: 11,
  inbound_id: 3,
  remark: 'Fast',
  port: 443,
  ...texts,
  alpns: ['h2'],
  enable: true,
  develop: false,
  network: 'ws',
  finger_print: 'chrome',
  security: 'tls',
  type: 'vless'
};

test('a link moves to another inbound with all its fields, and both rows follow', async () => {
  const server = await openPage([inbound, second]);
  server.put.mockImplementation(async (url, values) => {
    const moved = { ...link, ...values };
    server.inbounds = [
      { ...inbound, links: [] },
      { ...second, links: [moved, { ...moved, id: 12, develop: true }] }
    ];
    return { data: moved };
  });
  const dialog = await openLinks();
  await click('Edit Fast', within(dialog));
  await waitFor(() => expect(field('inbound_id')).toHaveValue('3'));
  expect(screen.getByLabelText('Search label')).toHaveValue('label');
  await choose('inbound_id', 'Germany: Second');
  await click('Save');

  await waitFor(() => expect(server.put).toHaveBeenCalled());
  expect(server.put.mock.calls[0]).toEqual(['inbound-links/11', { ...linkFields, inbound_id: 4 }]);
  expect(await within(dialog).findByText(/^No links yet/)).toBeInTheDocument();
  expect(screen.getByText('1 of 2 shown')).toBeInTheDocument();
});

test('an old link with empty values can be saved', async () => {
  const empty = Object.fromEntries(Object.keys(texts).map((name) => [name, null]));
  const { put } = await openPage([
    { ...inbound, links: [{ ...link, ...empty, alpns: null, enable: null, develop: null }] }
  ]);
  put.mockResolvedValue({ data: link });
  const dialog = await openLinks();
  await click('Edit Fast', within(dialog));
  await waitFor(() => expect(field('inbound_id')).toHaveValue('3'));
  await click('Save');

  await waitFor(() => expect(put).toHaveBeenCalled());
  expect(put.mock.calls[0][1]).toEqual({
    ...linkFields,
    ...Object.fromEntries(Object.keys(texts).map((name) => [name, ''])),
    alpns: null,
    enable: false,
    develop: false
  });
});

test('a refused link stays in the form', async () => {
  const { put } = await openPage([inbound]);
  const error = { response: { status: 422 } };
  put.mockRejectedValue(error);
  const dialog = await openLinks();
  await click('Edit Fast', within(dialog));
  await waitFor(() => expect(field('inbound_id')).toHaveValue('3'));
  fill('remark', 'Typed');
  await click('Save');

  await waitFor(() => expect(Http.error).toHaveBeenCalledWith(error));
  // a closing form leaves the page only after its transition
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect(field('remark')).toHaveValue('Typed');
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
});

test('a saved link cannot be saved again while its form closes', async () => {
  const { post } = await openPage([inbound]);
  post.mockResolvedValue({ data: link });
  const dialog = await openLinks();
  await click('New link', within(dialog));
  await waitFor(() => expect(field('inbound_id')).toHaveValue('3'));
  fill('remark', 'New');
  fill('port', '443');
  const button = screen.getByRole('button', { name: 'Save' });
  await userEvent.click(button);
  await waitFor(() => expect(Http.success).toHaveBeenCalled());
  expect(button).toBeDisabled();

  // opened again, it is a new form
  await userEvent.click(await reachable('New link', dialog));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
  expect(field('remark')).toHaveValue('');
});

test('texts longer than their columns are refused', async () => {
  const { put } = await openPage([
    { ...inbound, links: [{ ...link, address: 'a'.repeat(129), path: 'p'.repeat(401) }] }
  ]);
  const dialog = await openLinks();
  await click('Edit Fast', within(dialog));
  await waitFor(() => expect(field('inbound_id')).toHaveValue('3'));
  await click('Save');

  expect(await screen.findByText('Address must be at most 128 characters')).toBeInTheDocument();
  expect(screen.getByText('Path must be at most 400 characters')).toBeInTheDocument();
  expect(put).not.toHaveBeenCalled();
});

const UNREAD = 'Saved, but the list could not be refreshed. Refresh the page.';

test('one inbound that cannot be read again does not hold back the other', async () => {
  const server = await openPage([inbound, second]);
  server.put.mockResolvedValue({ data: { ...link, inbound_id: 4 } });
  const dialog = await openLinks();
  await click('Edit Fast', within(dialog));
  await waitFor(() => expect(field('inbound_id')).toHaveValue('3'));
  server.get.mockImplementation((url) =>
    url === 'inbounds/3'
      ? Promise.reject(new Error('down'))
      : Promise.resolve({ data: { ...second, links: [link, { ...link, id: 12, develop: true }] } })
  );
  await click('Save');

  expect(await screen.findByText('1 of 2 shown')).toBeInTheDocument();
  expect(Notification.danger.mock.calls).toEqual([[UNREAD]]);
  expect(Http.error).not.toHaveBeenCalled();
});
