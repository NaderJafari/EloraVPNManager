import { useState } from 'react';
import { difference, mapValues, pick } from 'lodash';
import * as yup from 'yup';
import { named } from 'pages/payments/PaymentForm';
import { useGet } from 'ui/data';
import { useAsk } from 'ui/Dialog';
import { codeOf, errorText } from 'ui/errors';
import { CheckField, ManyField, NumberField, SelectField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { Note } from 'ui/kit';
import { FormPanel, saveRecord } from 'ui/Panel';
import { nameOf } from './list';
import OWN_FORMATS, { TYPES } from './ownFormats';

const PORT = m('Enter a whole number from 1 to 65535.');
const WHOLE = m('Enter a whole number.');
const SECURITIES = [
  { id: 'tls', name: 'TLS' },
  { id: 'reality', name: 'REALITY' },
  { id: 'none', name: m('None') }
];
const ids = (names) => names.map((id) => ({ id, name: id }));
const ALPNS = ids(['h2', 'h3', 'http/1.1']);
const NETWORKS = ids(['tcp', 'ws', 'grpc', 'kcp', 'httpupgrade', 'xhttp']);
const PATH_NETWORKS = ['ws', 'httpupgrade', 'xhttp'];
const NO_FINGERPRINT = { id: 'none', name: m('None') };
// the same as FINGERPRINTS in the server
const FINGERPRINTS = [
  NO_FINGERPRINT,
  ...ids([
    'chrome',
    'firefox',
    'safari',
    'ios',
    'android',
    'edge',
    '360',
    'qq',
    'random',
    'randomized',
    'randomizednoalpn',
    'unsafe'
  ])
];
// a link with fixed values knows only the old ones
const PINNED_NETWORKS = [
  { id: 'ws', name: 'Websocket' },
  { id: 'tcp', name: 'TCP' },
  { id: 'grpc', name: 'gRPC' },
  ...ids(['kcp', 'http', 'httpupgrade', 'splithttp'])
];
const PINNED_FINGERPRINTS = [
  NO_FINGERPRINT,
  { id: 'chrome', name: 'Chrome' },
  { id: 'firefox', name: 'FireFox' }
];

const LENGTHS = {
  remark: 128,
  address: 128,
  host: 128,
  sni: 128,
  domain: 128,
  path: 400,
  pbk: 400,
  sid: 400,
  spx: 400
};
const texts = mapValues(LENGTHS, () => yup.string());
const inbound_id = yup.number().nullable().required(m('Choose an inbound.'));
const followSchema = yup.object({
  ...texts,
  inbound_id,
  port: yup
    .number()
    .transform((value, typed) => (typed === '' ? null : value))
    .nullable()
    .typeError(PORT)
    .min(1, PORT)
    .max(65535, PORT)
});
const choice = yup.string().nullable().required(m('Choose one.'));
const pinnedSchema = yup.object({
  ...texts,
  remark: yup.string().trim().required(m('Write a name.')),
  inbound_id,
  port: yup.number().typeError(WHOLE).required(WHOLE),
  security: choice,
  finger_print: choice,
  type: choice,
  network: choice
});

const LISTS = ['security', 'network', 'finger_print', 'type'];
// old rows may hold null; a new link has no values of its own
const formOf = (link, inbound) => ({
  ...(link && { id: link.id }),
  ...mapValues(LENGTHS, (_, name) => link?.[name] ?? ''),
  ...Object.fromEntries(
    LISTS.filter((name) => link?.pinned || name !== 'type').map((name) => [
      name,
      link?.[name] || null
    ])
  ),
  port: link?.port ?? '',
  alpns: link?.alpns ?? [],
  inbound_id: link?.inbound_id ?? inbound.id,
  enable: link ? Boolean(link.enable) : true,
  develop: Boolean(link?.develop),
  // the server refuses it when the link was switched meanwhile
  pinned: Boolean(link?.pinned)
});

// the others are always shown
const CHANGING = [
  'security',
  'network',
  'finger_print',
  'alpns',
  'sni',
  'host',
  'path',
  'pbk',
  'sid',
  'spx'
];

/** What the chosen inbound says, and which of the changing fields it uses. */
export const usedBy = (values, { link, inbound, inbounds }) => {
  // the link may move to another inbound
  const target = inbounds.find(({ id }) => id === values.inbound_id) ?? inbound;
  const defaults = target.link_defaults;
  const ownFormat = OWN_FORMATS[target.protocol];
  const used = (name) => (ownFormat ? defaults?.[name] : values[name] || defaults?.[name]);
  const security = used('security');
  const network = used('network');
  const usesPath =
    !defaults ||
    (network === defaults.network ? defaults.uses_path : PATH_NETWORKS.includes(network));
  const fields = ownFormat?.fields ?? [
    'security',
    ...(security === 'none' ? [] : ['sni', 'finger_print']),
    ...(['none', 'reality'].includes(security) ? [] : ['alpns']),
    ...(usesPath ? ['host', 'path'] : []),
    ...['network', 'pbk', 'sid', 'spx'].filter((name) => link?.[name])
  ];
  return { defaults, ownFormat, security, network, fields };
};

const Text = ({ name, ...props }) => (
  <TextField name={name} dir="ltr" maxLength={LENGTHS[name]} {...props} />
);

const SearchLabel = () => (
  <Text
    name="domain"
    label={t('Search label')}
    dir="auto"
    hint={t('Never in the link itself. The search here and ?q= in subscription addresses use it.')}
  />
);

const InboundField = ({ inbounds }) => (
  <SelectField
    name="inbound_id"
    label={t('Inbound')}
    required
    options={inbounds.map((one) => ({ id: one.id, name: `${one.host.name}: ${nameOf(one)}` }))}
  />
);

const Shown = () => (
  <>
    <CheckField name="enable" label={t('Show to customers')} />
    <CheckField
      name="develop"
      label={t('Develop')}
      hint={t('Customers do not get it in their normal subscription')}
    />
  </>
);

/** A link with fixed values has all of them itself. */
const PinnedFields = ({ inbounds }) => (
  <>
    <Text name="remark" label={t('Name')} dir="auto" required />
    <InboundField inbounds={inbounds} />
    <Text name="address" label={t('Address')} />
    <NumberField plain name="port" label={t('Port')} required />
    <Text name="host" label={t('Request host')} />
    <Text name="sni" label="SNI" />
    <Text name="path" label={t('Path')} />
    <SelectField name="type" label={t('Type')} empty={t('Choose')} options={TYPES} />
    <SelectField
      name="network"
      label={t('Network')}
      empty={t('Choose')}
      options={PINNED_NETWORKS}
    />
    <SelectField
      name="security"
      label={t('Security')}
      empty={t('Choose')}
      options={named(SECURITIES)}
    />
    <SelectField
      name="finger_print"
      label={t('Finger print')}
      empty={t('Choose')}
      options={named(PINNED_FINGERPRINTS)}
    />
    <ManyField name="alpns" label="ALPN" options={ALPNS} />
    <Text name="pbk" label="PBK" />
    <Text name="sid" label="SID" />
    <Text name="spx" label="SPX" />
    <SearchLabel />
    <Shown />
  </>
);

/** An empty field takes its value from x-ui. Fields the inbound does not use are hidden. */
const FollowFields = ({ values, link, inbound, inbounds }) => {
  const { defaults, ownFormat, security, network, fields } = usedBy(values, {
    link,
    inbound,
    inbounds
  });
  // with its own security or network a link gets none of these from x-ui
  const notUsed = [
    ...(security === defaults?.security ? [] : ['sni', 'finger_print', 'alpns']),
    ...(network === defaults?.network ? [] : ['host', 'path'])
  ];
  const fromXui = (name) => {
    if (!defaults) return t('From x-ui (not read yet)');
    const value = notUsed.includes(name) ? null : [defaults[name]].flat().join(', ');
    return value ? t('From x-ui: {value}', { value }) : t('From x-ui: empty');
  };
  const text = (name, label, props) => (
    <Text name={name} label={label} placeholder={fromXui(name)} {...props} />
  );
  const list = (name, label, options) => (
    <SelectField name={name} label={label} empty={fromXui(name)} options={named(options)} />
  );
  const has = (name) => fields.includes(name);
  return (
    <>
      <p className="muted">
        {defaults?.internal_only
          ? t(
              'This inbound listens only on its own server. Enter the address and port that customers use.'
            )
          : t('An empty field takes its value from x-ui, also when it changes there later.')}
      </p>
      {ownFormat?.note && <Note>{t(ownFormat.note)}</Note>}
      {text('remark', t('Name'), {
        dir: 'auto',
        hint: defaults?.network === 'mtproto' && t('The customer’s link has no name.')
      })}
      <InboundField
        inbounds={inbounds.filter(
          ({ id, protocol }) => !OWN_FORMATS[protocol]?.noLinks || id === link?.inbound_id
        )}
      />
      {text('address', t('Address'))}
      <NumberField plain name="port" label={t('Port')} placeholder={fromXui('port')} />
      {has('security') && list('security', t('Security'), SECURITIES)}
      {has('sni') && text('sni', 'SNI')}
      {has('finger_print') && list('finger_print', t('Finger print'), FINGERPRINTS)}
      {has('alpns') && (
        <ManyField
          name="alpns"
          label="ALPN"
          options={ALPNS}
          hint={!values.alpns.length && fromXui('alpns')}
        />
      )}
      {has('host') && text('host', t('Request host'))}
      {has('path') && text('path', t('Path'))}
      {has('network') && list('network', t('Network'), NETWORKS)}
      {has('pbk') && text('pbk', t('Public key'))}
      {has('sid') && text('sid', t('Short ID'))}
      {has('spx') && text('spx', 'SpiderX')}
      <SearchLabel />
      <Shown />
    </>
  );
};

/** A new link of `inbound`, or one of its links. */
const LinkForm = ({ link: given, inbound: shown, onClose }) => {
  // the page behind the form reads them again
  const [{ link, inbound }] = useState({ link: given, inbound: shown });
  const inbounds = useGet('inbounds').data?.inbounds ?? [inbound];
  const [ask, question] = useAsk();
  const saved = formOf(link, inbound);
  const pinned = saved.pinned;
  const hiddenIn = (values) =>
    pinned ? [] : difference(CHANGING, usedBy(values, { link, inbound, inbounds }).fields);

  const save = async (values) => {
    // the server clears what is not sent: a hidden field goes back as it was saved
    const body = { ...values, ...pick(saved, hiddenIn(values)) };
    try {
      await saveRecord('inbound-links', body);
    } catch (error) {
      if (codeOf(error) !== 'shared_account') throw error;
      const agreed = await ask({
        title: t('Show this link to customers?'),
        texts: [errorText(error)],
        ok: t('Show the link'),
        bad: true
      });
      if (!agreed) return false;
      await saveRecord('inbound-links', body, { params: { confirm_shared: true } });
    }
    return true;
  };

  return (
    <>
      <FormPanel
        title={link ? t('Edit link') : t('New link')}
        initial={saved}
        // nobody sees an error in a hidden field
        schema={pinned ? pinnedSchema : yup.lazy((values) => followSchema.omit(hiddenIn(values)))}
        save={save}
        submit={link ? t('Save') : t('Create link')}
        onClose={onClose}
      >
        {({ values }) =>
          pinned ? (
            <PinnedFields inbounds={inbounds} />
          ) : (
            <FollowFields {...{ values, link, inbound, inbounds }} />
          )
        }
      </FormPanel>
      {question}
    </>
  );
};

export default LinkForm;
