import * as yup from 'yup';
import { domain, whole } from 'pages/hosts/HostForm';
import { SECURITIES, TYPES } from 'pages/inbounds/list';
import { named } from 'pages/payments/PaymentForm';
import { CheckField, ManyField, NumberField, SelectField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { FormPanel, saveRecord } from 'ui/Panel';
import { NETWORKS, useInbounds } from './list';

const ALPNS = ['h2', 'h3', 'http/1.1'].map((id) => ({ id, name: id }));
export const FINGERPRINTS = [
  { id: 'none', name: m('None') },
  { id: 'chrome', name: 'Chrome' },
  { id: 'firefox', name: 'FireFox' }
];

const schema = yup.object({
  remark: yup.string().trim().required(m('Write a name.')),
  inbound_id: yup.number().nullable().required(m('Choose an inbound.')),
  port: whole,
  domain
});

const EMPTY = {
  remark: '',
  inbound_id: null,
  port: 0,
  domain: '',
  host: '',
  sni: '',
  address: '',
  path: '',
  pbk: '',
  sid: '',
  spx: '',
  alpns: [],
  security: 'tls',
  finger_print: 'none',
  type: 'vless',
  network: 'ws',
  enable: true,
  develop: false
};

const ConfigForm = ({ config, onClose }) => (
  <FormPanel
    title={config ? t('Edit config') : t('New config')}
    initial={config ? { ...config, alpns: config.alpns || [] } : EMPTY}
    schema={schema}
    save={(values) => saveRecord('inbound-configs', values)}
    submit={config ? t('Save') : t('Create config')}
    onClose={onClose}
  >
    <TextField name="remark" label={t('Remark')} required />
    <SelectField
      name="inbound_id"
      label={t('Inbound')}
      required
      empty={t('Choose')}
      options={useInbounds()}
    />
    <NumberField plain name="port" label={t('Port')} required />
    <TextField name="domain" label={t('Domain')} dir="ltr" required />
    <TextField name="address" label={t('Address')} dir="ltr" />
    <TextField name="host" label={t('Request host')} dir="ltr" />
    <TextField name="sni" label="SNI" dir="ltr" />
    <TextField name="path" label={t('Path')} dir="ltr" />
    <SelectField name="type" label={t('Type')} options={TYPES} />
    <SelectField name="network" label={t('Network')} options={NETWORKS} />
    <SelectField name="security" label={t('Security')} options={named(SECURITIES)} />
    <SelectField name="finger_print" label={t('Finger print')} options={named(FINGERPRINTS)} />
    <ManyField name="alpns" label="ALPN" options={ALPNS} />
    <TextField name="pbk" label="PBK" dir="ltr" />
    <TextField name="sid" label="SID" dir="ltr" />
    <TextField name="spx" label="SPX" dir="ltr" />
    <CheckField name="enable" label={t('Enabled')} />
    <CheckField name="develop" label={t('Develop')} hint={t('Only test accounts get it')} />
  </FormPanel>
);

export default ConfigForm;
