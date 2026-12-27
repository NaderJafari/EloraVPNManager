import * as yup from 'yup';
import HttpService from 'components/httpService';
import { refreshAll } from 'ui/data';
import { CheckField, PasswordField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { notify } from 'ui/kit';
import { FormPanel } from 'ui/Panel';
import { latinDigits } from 'utils/latinDigits';

const EMPTY = {
  username: '',
  first_name: '',
  last_name: '',
  password: '',
  telegram_chat_id: '',
  telegram_username: '',
  phone_number: '',
  enable: true,
  banned: false,
  force_join_channel: false
};

const schema = yup.object({
  username: yup
    .string()
    .required(m('Write a username.'))
    // the same rule as the server's
    .matches(
      /^(?=\w{3,32}\b)[a-zA-Z0-9]+(?:_[a-zA-Z0-9]+)*$/,
      m('3 to 32 letters a to z, digits, and _ in between.')
    ),
  password: yup.string().min(8, m('At least 8 characters.')),
  telegram_chat_id: yup
    .string()
    .nullable()
    .transform((value) => latinDigits(value ?? '').trim())
    .matches(/^-?\d*$/, m('Enter a whole number.'))
});

// two customers may both have no phone, but not the same empty one
const orNull = (value) => latinDigits(String(value ?? '')).trim() || null;

/** What the server stores for a customer. `user` keeps the fields that the form does not show. */
export const userRequest = (values, user) => ({
  ...(user
    ? { id: user.id, description: user.description }
    : { password: values.password || null }),
  username: values.username.trim(),
  first_name: values.first_name?.trim() || null,
  last_name: values.last_name?.trim() || null,
  telegram_chat_id: orNull(values.telegram_chat_id),
  telegram_username: orNull(values.telegram_username)?.replace(/^@/, '') || null,
  phone_number: orNull(values.phone_number),
  enable: values.enable,
  banned: values.banned,
  force_join_channel: values.force_join_channel
});

const UserForm = ({ user, onClose }) => {
  const save = (values) => {
    const body = userRequest(values, user);
    const request = user
      ? HttpService().put(`users/${user.id}`, body)
      : HttpService().post('users', body);
    return request.then(() => {
      notify(user ? t('Saved.') : t('The user is created.'));
      refreshAll();
    });
  };
  return (
    <FormPanel
      title={user ? t('Edit user') : t('New user')}
      initial={
        user ? Object.fromEntries(Object.keys(EMPTY).map((key) => [key, user[key] ?? ''])) : EMPTY
      }
      schema={schema}
      save={save}
      submit={user ? t('Save') : t('Create user')}
      onClose={onClose}
    >
      <TextField name="first_name" label={t('First name')} />
      <TextField name="last_name" label={t('Last name')} />
      <TextField name="username" label={t('Username')} required dir="ltr" />
      {!user && (
        <PasswordField
          name="password"
          label={t('Password')}
          hint={t('At least 8 characters. Empty makes a random one.')}
          autoComplete="new-password"
        />
      )}
      <TextField name="phone_number" label={t('Phone number')} dir="ltr" inputMode="tel" />
      <TextField name="telegram_username" label={t('Telegram username')} dir="ltr" />
      <TextField
        name="telegram_chat_id"
        label={t('Telegram chat ID')}
        dir="ltr"
        inputMode="numeric"
      />
      <CheckField name="enable" label={t('Enabled')} />
      <CheckField
        name="banned"
        label={t('Banned')}
        hint={t('Turns the services off. No order, renewal or top-up')}
      />
      <CheckField name="force_join_channel" label={t('Force join channel')} />
    </FormPanel>
  );
};

export default UserForm;
