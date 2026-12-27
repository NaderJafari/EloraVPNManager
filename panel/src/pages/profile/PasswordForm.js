import * as yup from 'yup';
import { changePassword } from 'services/adminService';
import { PasswordField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { PageForm } from 'ui/Panel';

// as the server counts: an emoji is one character
const characters = (text) => [...(text || '')].length;

// The server checks the rest: common passwords and the username.
const schema = yup.object({
  current_password: yup.string().required(m('Enter your current password.')),
  new_password: yup
    .string()
    .required(m('Enter a new password.'))
    .test('length', m('Use at least 12 characters.'), (value) => characters(value) >= 12),
  repeated: yup
    .string()
    .required(m('Repeat the new password.'))
    .oneOf([yup.ref('new_password')], m('The two passwords are not the same.'))
});

const EMPTY = { current_password: '', new_password: '', repeated: '' };

/** `onDone` runs after the new token is saved. */
const PasswordForm = ({ onDone }) => (
  <PageForm
    clear
    initial={EMPTY}
    schema={schema}
    save={(values) => changePassword(values.current_password, values.new_password).then(onDone)}
    submit={t('Change password')}
  >
    <PasswordField
      name="current_password"
      label={t('Current password')}
      autoComplete="current-password"
    />
    <PasswordField
      name="new_password"
      label={t('New password')}
      autoComplete="new-password"
      hint={t('At least 12 characters. A few unrelated words work well.')}
    />
    <PasswordField
      name="repeated"
      label={t('Repeat the new password')}
      autoComplete="new-password"
    />
  </PageForm>
);

export default PasswordForm;
