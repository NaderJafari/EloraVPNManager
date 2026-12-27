import { useCallback, useEffect, useRef, useState } from 'react';
import { useFormikContext } from 'formik';
import * as yup from 'yup';
import HttpService from 'components/httpService';
import { hasAccounts } from 'pages/inbounds/ownFormats';
import { useGet } from 'ui/data';
import { eloraOnly, NOT_REMOVED, useAsk } from 'ui/Dialog';
import { codeOf, errorText, refusal } from 'ui/errors';
import { CheckField, NumberField, PasswordField, SelectField, TextField } from 'ui/fields';
import { copyName, num } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Button, Failed, Loading, Note, Segments } from 'ui/kit';
import { FormPanel, saveRecord } from 'ui/Panel';
import { useZones } from 'ui/pickers';
import { runCheck, Steps } from './Check';
import Picker, { changesOf, FLOW_CHANGES, isNameless, savedRow, withFound } from './Picker';

const IP = /^((25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(25[0-5]|2[0-4]\d|[01]?\d\d?)$/;
// the server has the exact rules; an IPv6 address has two colons or more
const ADDRESS = /^\s*([^\s/:@]+|\[?[\da-f]*:[\da-f]*:[\da-f:.]*\]?)\s*$/i;
const PORT = m('Enter a whole number from 1 to 65535.');
const address = yup.string().matches(ADDRESS, {
  message: m('Write a domain or an IP address, without https:// and without the port.'),
  excludeEmptyString: true
});

const API_TOKEN = 'api_token'; // the username that marks a token
// the server knows both, in any letter case
const signInOf = ({ username }) =>
  [API_TOKEN, 'bearer'].includes((username ?? '').trim().toLowerCase()) ? 'token' : 'password';

const schemaFor = (host) =>
  yup.object({
    name: yup.string().trim().required(m('Write a name.')),
    host_zone_id: yup.number().nullable().required(m('Choose a zone.')),
    domain: address.required(m('Write the address of the x-ui panel.')),
    port: yup.number().typeError(PORT).min(1, PORT).max(65535, PORT).required(PORT),
    // a saved one is of no use for the other way to sign in
    password: yup
      .string()
      .when('sign_in', (signIn, schema) =>
        host.id && signIn === signInOf(host)
          ? schema
          : schema.required(
              signIn === 'token' ? m('Write the API token.') : m('Write the password.')
            )
      ),
    link_address: address,
    ip: yup.string().matches(IP, { message: m('Write an IPv4 address.'), excludeEmptyString: true })
  });

// what a connection check needs; the other fields may still be empty
const CHECK_FIELDS = ['domain', 'port', 'password'];

const EMPTY = {
  name: '',
  host_zone_id: null,
  domain: '',
  port: '',
  master: true,
  api_path: '/panel/api',
  sign_in: 'password',
  username: '',
  password: '',
  link_address: '',
  ip: '',
  enable: true,
  type: 'X-UI-MHSANAEI'
};

// the form's own fields; a blank password keeps the saved one
const formOf = (host) => {
  if (!host.id && !host.copy_of) return { ...EMPTY, host_zone_id: host.host_zone_id ?? null };
  const signIn = signInOf(host);
  return {
    ...(host.id && { id: host.id }),
    // old rows may hold null, and the server leaves out an ip that is the domain
    ...Object.fromEntries(Object.keys(EMPTY).map((name) => [name, host[name] ?? ''])),
    master: Boolean(host.master),
    enable: Boolean(host.enable),
    sign_in: signIn,
    username: signIn === 'token' ? '' : host.username ?? '',
    password: '',
    ...(host.copy_of && {
      name: copyName(host.name ?? ''),
      domain: '',
      ip: '',
      link_address: '',
      enable: false
    })
  };
};

const requestOf = ({ sign_in: signIn, ...values }) => ({
  ...values,
  username: signIn === 'token' ? API_TOKEN : values.username
});

// an answer of x-ui is only good for the connection it came from
const SERVER = ['domain', 'port', 'api_path'];
const CONNECTION = [...SERVER, 'master', 'sign_in', 'username', 'password'];
const connectionOf = (values, names = CONNECTION) =>
  JSON.stringify(names.map((name) => String(values[name])));

/** The number of active accounts in a zone; undefined until it is known. */
const useAccountsIn = (zoneId) =>
  useGet(zoneId ? `host-zones/${zoneId}/active-accounts` : null).data?.total;

const passwordHint = (host, signIn) => {
  if (!host.id || signIn !== signInOf(host)) return undefined;
  if (!host.has_password)
    return signIn === 'token' ? t('No API token is saved.') : t('No password is saved.');
  return signIn === 'token'
    ? t('Leave it empty to keep the saved API token.')
    : t('Leave it empty to keep the saved password.');
};

const Connection = ({ host, picker }) => {
  const form = useFormikContext();
  const { values } = form;
  const latest = useRef();
  latest.current = values;
  const listedFrom = useRef(); // the server of the rows
  const { check, setCheck, setRows, sources } = picker;
  const isToken = values.sign_in === 'token';
  const isConnected = check.connection === connectionOf(values);

  const connect = async () => {
    const errors = await form.validateForm();
    const invalid = CHECK_FIELDS.filter((name) => errors[name]);
    if (invalid.length) {
      form.setTouched({
        ...form.touched,
        ...Object.fromEntries(invalid.map((name) => [name, true]))
      });
      return;
    }
    setCheck({ loading: true });
    const { steps, error, inbounds } = await runCheck(
      'middleware/hosts/test-connection',
      requestOf(values)
    );
    if (connectionOf(latest.current) !== connectionOf(values)) {
      setCheck({ error: t('The connection changed during the check. Connect again.') });
      return;
    }
    // a check that failed has an empty list too
    const listed = steps?.some(
      ({ key, status }) => key === 'inbounds' && ['ok', 'warn'].includes(status)
    );
    if (listed) {
      const server = connectionOf(values, SERVER);
      const isSame = listedFrom.current === server;
      listedFrom.current = server;
      setRows((all) =>
        withFound(isSame ? all : all.filter(({ id }) => id), inbounds, host.copy_of ? sources : [])
      );
    }
    setCheck({ steps, error, connection: listed && connectionOf(values) });
  };

  const onKeyDown = (event) => {
    if (event.key !== 'Enter' || isConnected || !CONNECTION.includes(event.target.name)) return;
    event.preventDefault();
    if (sources && !check.loading) connect();
  };

  return (
    <section onKeyDown={onKeyDown}>
      <h2>{t('Connection')}</h2>
      <TextField name="name" label={t('Name')} required maxLength={128} />
      <SelectField
        name="host_zone_id"
        label={t('Zone')}
        required
        empty={t('Choose')}
        options={useZones()}
      />
      <TextField
        name="domain"
        label={t('Panel address')}
        dir="ltr"
        required
        hint={t('A domain or an IP address')}
      />
      <NumberField plain name="port" label={t('Port')} required />
      <CheckField name="master" label={t('Use HTTPS')} />
      <TextField name="api_path" label={t('Panel path')} dir="ltr" />
      <div className="field">
        {t('Sign in with')}
        <Segments
          label={t('Sign in with')}
          options={[
            { id: 'password', name: t('Username and password') },
            { id: 'token', name: t('API token') }
          ]}
          value={values.sign_in}
          onChange={(signIn) => form.setValues({ ...values, sign_in: signIn, password: '' })}
        />
      </div>
      {!isToken && <TextField name="username" label={t('Username')} dir="ltr" maxLength={34} />}
      <PasswordField
        name="password"
        label={isToken ? t('API token') : t('Password')}
        autoComplete="new-password"
        maxLength={128}
        hint={passwordHint(host, values.sign_in)}
      />
      <div className="actions">
        <Button
          kind={isConnected ? '' : 'pri'}
          busy={check.loading}
          disabled={!sources}
          onClick={connect}
        >
          {t('Connect')}
        </Button>
      </div>
      <Steps {...check} />
    </section>
  );
};

const Inbounds = ({ host, picker, reload }) => {
  const { values } = useFormikContext();
  const { rows, setRows, check, sources, showErrors } = picker;
  const zoneId = values.host_zone_id;
  const zone = useZones().find(({ id }) => id === zoneId)?.name;
  const accounts = useAccountsIn(zoneId);
  const isConnected = check.connection === connectionOf(values);

  const change = useCallback(
    (key, changes) =>
      setRows((all) =>
        all.map((row) => (row.key === key ? { ...row, ...changes, touched: true } : row))
      ),
    [setRows]
  );

  const hint = () => {
    if (isConnected)
      return rows.length ? '' : t('x-ui has no inbounds. Add one there, then connect again.');
    if (check.connection) return t('The connection changed. Connect again to tick new inbounds.');
    return host.id
      ? t('Connect to see the other inbounds in x-ui.')
      : t('Connect to see the inbounds in x-ui.');
  };

  const { added, edited } = changesOf(rows);
  const getAccounts = added.some(({ protocol }) => hasAccounts(protocol));
  const isMoved = host.id && host.domain && values.domain.trim() !== host.domain;
  const notes = [
    getAccounts &&
      !values.enable &&
      t('The host is off. Accounts are created after you turn it on.'),
    getAccounts &&
      values.enable &&
      zone &&
      (accounts === undefined
        ? t(
            'All active accounts of zone {zone} will be created on the new inbounds within about a minute.',
            { zone }
          )
        : t(
            '{n} active accounts of zone {zone} will be created on the new inbounds within about a minute.',
            { n: num(accounts), zone }
          )),
    added.some(({ copy_of: from }) => from) &&
      t(
        'Links that may still lead to the old server, or have their own values, start hidden. Check them on the page of each inbound.'
      ),
    isMoved &&
      host.enable &&
      t('Accounts on the old server stay on. Turn the host off first if they should stop.'),
    isMoved &&
      !host.enable &&
      host.accounts_off === 'pending' &&
      t(
        'Accounts on the old server may stay on. Wait until the host says Off, then change the address.'
      ),
    host.id &&
      zone &&
      zoneId !== host.host_zone_id &&
      t(
        'The zone changes: accounts of zone {old} will be removed from the server, and those of zone {zone} will be created.',
        { old: host.host_zone?.name, zone }
      ),
    edited.some(({ flow, saved }) => flow !== saved.flow) && t(FLOW_CHANGES)
  ].filter(Boolean);

  return (
    <section>
      <h2>{t('Inbounds')}</h2>
      {sources === null && <Loading />}
      {sources === false && (
        <Failed onRetry={reload}>{t('The saved inbounds could not be loaded')}</Failed>
      )}
      {sources && (
        <>
          {hint() && (
            <p role="status" className="muted">
              {hint()}
            </p>
          )}
          {rows.length > 0 && (
            <Picker {...{ rows, setRows, showErrors }} onChange={change} ready={isConnected} />
          )}
        </>
      )}
      <div role="status">
        {notes.map((note) => (
          <Note key={note}>{note}</Note>
        ))}
      </div>
    </section>
  );
};

/**
 * A new host, a saved one (`host.id`), or a copy (`host.copy_of`: id of the source). The host and
 * its inbounds are saved in one request.
 */
const HostForm = ({ host: given = {}, onClose }) => {
  const [host] = useState(given); // the page behind the form reads it again
  const [schema] = useState(() => schemaFor(host));
  const sourceId = host.id ?? host.copy_of;
  const [sources, setSources] = useState(sourceId ? null : []); // null: loading, false: failed
  const [rows, setRows] = useState([]);
  const [check, setCheck] = useState({});
  const [showErrors, setShowErrors] = useState(false);
  const [ask, question] = useAsk();
  const accounts = useAccountsIn(host.id && host.host_zone_id);

  const load = useCallback(() => {
    if (!sourceId) return;
    setSources(null);
    HttpService()
      .get('inbounds', { params: { host_id: sourceId } })
      .then(({ data }) => {
        setSources(data.inbounds);
        if (host.id) setRows(data.inbounds.map(savedRow));
      })
      .catch(() => setSources(false));
  }, [sourceId, host.id]);
  useEffect(load, [load]);

  const save = async (values) => {
    const { added, edited, removed } = changesOf(rows);
    if (added.length && check.connection !== connectionOf(values))
      throw refusal(m('Connect again before you save new inbounds.'));
    if (rows.some(isNameless)) {
      setShowErrors(true);
      throw refusal(m('Write a name for each new or changed inbound.'));
    }
    const picked = [...added, ...edited].map(({ key, remark, flow, copy_of }) => ({
      key,
      remark,
      flow,
      copy_of
    }));
    const body = {
      ...requestOf(values),
      ...((!host.id || picked.length > 0) && { inbounds: picked }),
      ...(removed.length > 0 && { removed_inbounds: removed.map(({ id }) => id) })
    };

    const names = removed.map(({ label }) => label).join(', ');
    const links = removed.reduce((sum, row) => sum + row.links, 0);
    const turnsOff = host.id && host.enable && !values.enable;
    if (removed.length || turnsOff) {
      const agreed = await ask({
        title: removed.length
          ? t('Remove {names} from this host?', { names })
          : t('Turn off {name}?', { name: host.name }),
        texts: [
          links > 0 &&
            t('Links that are deleted too: {n}. Customers no longer get them.', { n: links }),
          removed.length > 0 &&
            t(
              'The accounts of Elora on these inbounds are deleted on the server. This cannot be undone.'
            ),
          turnsOff &&
            t(
              'The host is turned off: customers no longer get its links, and its accounts are turned off on the server.'
            ),
          turnsOff && t('Inbounds that are on: {n}', { n: host.inbounds_on }),
          turnsOff && accounts !== undefined && t('Active accounts: {n}', { n: num(accounts) })
        ].filter(Boolean),
        ok: removed.length ? (turnsOff ? t('Remove and turn off') : t('Remove')) : t('Turn off'),
        bad: true
      });
      if (!agreed) return false;
    }
    try {
      await saveRecord('hosts', body);
    } catch (error) {
      if (codeOf(error) !== NOT_REMOVED) throw error;
      if (!(await ask(eloraOnly(names, errorText(error))))) return false;
      await saveRecord('hosts', { ...body, elora_only: true });
    }
    return true;
  };

  const picker = { rows, setRows, check, setCheck, sources, showErrors };
  const title = host.copy_of ? t('Copy host') : t('New host');
  return (
    <>
      <FormPanel
        title={host.id ? t('Edit host') : title}
        initial={formOf(host)}
        schema={schema}
        save={save}
        submit={host.id ? t('Save') : t('Create host')}
        onClose={onClose}
      >
        <Connection host={host} picker={picker} />
        <Inbounds host={host} picker={picker} reload={load} />
        <section>
          <h2>{t('Options')}</h2>
          <TextField
            name="link_address"
            label={t('Address for customer links')}
            dir="ltr"
            hint={t('Leave it empty to use the panel address.')}
          />
          <TextField name="ip" label={t('IP')} dir="ltr" hint={t('Optional, a note for you')} />
          <CheckField name="enable" label={t('Host is on')} />
        </section>
      </FormPanel>
      {question}
    </>
  );
};

export default HostForm;
