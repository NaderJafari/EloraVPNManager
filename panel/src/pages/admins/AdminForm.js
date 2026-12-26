import * as yup from 'yup';
import { createAdmin, updateAdmin } from 'services/adminService';
import { PasswordField, SelectField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { FormPanel } from 'ui/Panel';

export const contact = {
  full_name: yup.string().max(128, m('Use at most 128 characters.')),
  email_address: yup.string().email(m('This is not an email address.')).max(254),
  phone_number: yup.string().max(32, m('Use at most 32 characters.'))
};
// a username from before this rule stays as it is
const editSchema = yup.object(contact);
const newSchema = editSchema.shape({
  username: yup
    .string()
    .required(m('Enter a username.'))
    .matches(/^[A-Za-z0-9._-]{3,64}$/, m('Use 3 to 64 English letters, digits, dots, - or _.'))
});

/** Without `admin` it adds one. `onSaved` gets the answer of the server. */
const AdminForm = ({ admin, isSelf, onSaved, onClose }) => {
  const needsPassword = ({ role }) => !admin || role !== admin.role;
  const save = ({ username, role, password, ...rest }) =>
    (admin
      ? updateAdmin(
          admin.id,
          { ...rest, ...(role !== admin.role && { role }) },
          role !== admin.role && password
        )
      : createAdmin({ username, role, ...rest }, password)
    ).then(onSaved);

  return (
    <FormPanel
      title={admin ? t('Edit {name}', { name: admin.username }) : t('Add an admin')}
      initial={{
        username: admin?.username ?? '',
        role: admin?.role ?? 'admin',
        full_name: admin?.full_name ?? '',
        email_address: admin?.email_address ?? '',
        phone_number: admin?.phone_number ?? '',
        password: ''
      }}
      schema={admin ? editSchema : newSchema}
      validate={(values) =>
        needsPassword(values) && !values.password ? { password: m('Enter your password') } : {}
      }
      save={save}
      submit={admin ? t('Save') : t('Add admin')}
      onClose={onClose}
    >
      {({ values }) => (
        <>
          {!admin && (
            <TextField
              name="username"
              label={t('Username')}
              dir="ltr"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          )}
          <TextField name="full_name" label={t('Name')} />
          <TextField name="email_address" label={t('Email')} dir="ltr" />
          <TextField name="phone_number" label={t('Phone')} dir="ltr" />
          {!isSelf && (
            <SelectField
              name="role"
              label={t('Role')}
              options={[
                { id: 'admin', name: t('Admin') },
                { id: 'owner', name: t('Owner') }
              ]}
              hint={t(
                'Only owners can open the pages of the servers, Activity Log, Admins and Settings.'
              )}
            />
          )}
          {needsPassword(values) && (
            <PasswordField
              name="password"
              label={t('Your password')}
              autoComplete="current-password"
            />
          )}
        </>
      )}
    </FormPanel>
  );
};

export default AdminForm;
