import * as yup from 'yup';
import { CheckField, NumberField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { FormPanel, saveRecord } from 'ui/Panel';

const schema = yup.object({
  name: yup.string().trim().required(m('Write a name.')),
  max_account: yup
    .number()
    .typeError(m('Enter a whole number.'))
    .required(m('Enter a whole number.'))
});

const EMPTY = { name: '', max_account: 0, description: '', enable: true };

const ZoneForm = ({ zone, onClose }) => (
  <FormPanel
    title={zone ? t('Edit zone') : t('New zone')}
    initial={zone || EMPTY}
    schema={schema}
    save={(values) => saveRecord('host-zones', values)}
    submit={zone ? t('Save') : t('Create zone')}
    onClose={onClose}
  >
    <TextField name="name" label={t('Name')} required />
    <NumberField name="max_account" label={t('Max accounts')} required />
    <TextField area name="description" label={t('Description')} />
    <CheckField name="enable" label={t('Enabled')} />
  </FormPanel>
);

export default ZoneForm;
