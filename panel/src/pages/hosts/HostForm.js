import * as yup from 'yup';
import { CheckField, NumberField, PasswordField, SelectField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { FormPanel, saveRecord } from 'ui/Panel';
import { useZones } from 'ui/pickers';

const IP = /^((25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(25[0-5]|2[0-4]\d|[01]?\d\d?)$/;
export const domain = yup
  .string()
  .required(m('Write a domain.'))
  .matches(
    /(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]/,
    m('Write a domain such as de1.example.com.')
  );
export const whole = yup
  .number()
  .typeError(m('Enter a whole number.'))
  .required(m('Enter a whole number.'));

const schema = yup.object({
  name: yup.string().trim().required(m('Write a name.')),
  domain,
  port: whole,
  type: yup.string().nullable().required(m('Choose a type.')),
  ip: yup.string().required(m('Write an IP address.')).matches(IP, m('Write an IPv4 address.')),
  host_zone_id: yup.number().nullable().required(m('Choose a zone.'))
});

const SANAEI = 'X-UI-MHSANAEI';
const EMPTY = {
  name: '',
  domain: '',
  port: '',
  type: SANAEI,
  ip: '',
  host_zone_id: null,
  username: '',
  password: '',
  api_path: '/panel/api',
  enable: true,
  master: false
};

const HostForm = ({ host, zoneId = null, onClose }) => (
  <FormPanel
    title={host ? t('Edit host') : t('New host')}
    initial={host || { ...EMPTY, host_zone_id: zoneId }}
    schema={schema}
    save={(values) => saveRecord('hosts', values)}
    submit={host ? t('Save') : t('Create host')}
    onClose={onClose}
  >
    <TextField name="name" label={t('Name')} required />
    <TextField name="domain" label={t('Domain')} dir="ltr" required />
    <NumberField plain name="port" label={t('Port')} required />
    <SelectField
      name="type"
      label={t('Type')}
      required
      options={[...new Set([SANAEI, host?.type || SANAEI])].map((id) => ({ id, name: id }))}
    />
    <TextField name="ip" label={t('IP')} dir="ltr" required />
    <SelectField
      name="host_zone_id"
      label={t('Zone')}
      required
      empty={t('Choose')}
      options={useZones()}
    />
    <TextField name="username" label={t('Username')} dir="ltr" />
    <PasswordField name="password" label={t('Password')} autoComplete="new-password" />
    <TextField name="api_path" label={t('API path')} dir="ltr" />
    <CheckField name="enable" label={t('Enabled')} />
    <CheckField name="master" label={t('Master')} />
  </FormPanel>
);

export default HostForm;
