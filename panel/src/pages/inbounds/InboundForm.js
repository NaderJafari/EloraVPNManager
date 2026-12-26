import * as yup from 'yup';
import { domain, whole } from 'pages/hosts/HostForm';
import { named } from 'pages/payments/PaymentForm';
import { CheckField, NumberField, SelectField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { FormPanel, saveRecord } from 'ui/Panel';
import { SECURITIES, TYPES, useHosts } from './list';

const FLOWS = ['xtls-rprx-vision', 'xtls-rprx-vision-udp443'].map((id) => ({ id, name: id }));

const schema = yup.object({
  remark: yup.string().trim().required(m('Write a name.')),
  host_id: yup.number().nullable().required(m('Choose a host.')),
  key: whole,
  port: whole,
  domain,
  security: yup.string().nullable().required(m('Choose the security.')),
  type: yup.string().nullable().required(m('Choose a type.'))
});

const EMPTY = {
  remark: '',
  key: '',
  port: '',
  domain: 'test.elora',
  host_id: null,
  type: 'vless',
  security: null,
  request_host: '',
  sni: '',
  address: 'test.elora',
  path: '',
  flow: null,
  enable: true,
  develop: false
};

const InboundForm = ({ inbound, onClose }) => (
  <FormPanel
    title={inbound ? t('Edit inbound') : t('New inbound')}
    initial={inbound || EMPTY}
    schema={schema}
    save={(values) => saveRecord('inbounds', values)}
    submit={inbound ? t('Save') : t('Create inbound')}
    onClose={onClose}
  >
    <TextField name="remark" label={t('Remark')} required />
    <NumberField
      plain
      name="key"
      label={t('Key')}
      required
      hint={t('The ID of the inbound in the x-ui panel')}
    />
    <NumberField
      plain
      name="port"
      label={t('Port')}
      required
      hint={t('The port of the inbound in the x-ui panel')}
    />
    <TextField
      name="domain"
      label={t('Domain')}
      dir="ltr"
      required
      hint={t('The domain of the inbound in the x-ui panel')}
    />
    <SelectField
      name="host_id"
      label={t('Host')}
      required
      empty={t('Choose')}
      options={useHosts()}
    />
    <SelectField name="type" label={t('Type')} required options={TYPES} />
    <SelectField
      name="security"
      label={t('Security')}
      required
      empty={t('Choose')}
      options={named(SECURITIES)}
    />
    <SelectField name="flow" label="Flow" empty={t('None')} options={FLOWS} />
    <TextField name="request_host" label={t('Request host')} dir="ltr" />
    <TextField name="sni" label="SNI" dir="ltr" />
    <TextField name="address" label={t('Address')} dir="ltr" />
    <TextField name="path" label={t('Path')} dir="ltr" />
    <CheckField name="enable" label={t('Enabled')} />
    <CheckField name="develop" label={t('Develop')} hint={t('Only test accounts get it')} />
  </FormPanel>
);

export default InboundForm;
