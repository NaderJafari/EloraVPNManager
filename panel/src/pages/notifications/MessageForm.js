import { useState } from 'react';
import { Link } from 'react-router-dom';
import * as yup from 'yup';
import HttpService from 'components/httpService';
import { CustomerList } from 'ui/CustomerField';
import { refreshAll } from 'ui/data';
import { unsure } from 'ui/errors';
import { TextField } from 'ui/fields';
import { num } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Button, Name, notify } from 'ui/kit';
import { FormPanel } from 'ui/Panel';
import { messageFields } from './NotificationForm';

const schema = yup.object({
  ...messageFields,
  users: yup.array().min(1, m('Choose at least one customer.'))
});

/** One message to a few chosen customers. A whole group is the work of a campaign. */
const MessageForm = ({ onClose }) => {
  const [choosing, setChoosing] = useState(true);
  const save = ({ users, message, photo_url: photo }) => {
    const ids = users.map(({ id }) => id);
    return HttpService()
      .post('notifications/bulk_send', {
        user_ids: ids,
        notification: {
          user_id: ids[0], // the server asks for one, and sends to `user_ids`
          message,
          photo_url: photo.trim() || null,
          approve: true,
          level: 0,
          type: 'general',
          engine: 'telegram',
          status: 'pending'
        }
      })
      .then(() => {
        notify(t('The message is on its way to {n} users.', { n: num(ids.length) }));
        refreshAll();
      })
      .catch(
        unsure(
          m(
            'No clear answer from the server. Check the list before you try again: it may be sent already.'
          )
        )
      );
  };
  return (
    <FormPanel
      title={t('Message several users')}
      initial={{ users: [], message: '', photo_url: '' }}
      schema={schema}
      save={save}
      submit={t('Send to these users')}
      onClose={onClose}
    >
      {({ values, errors, touched, setFieldValue }) => (
        <>
          <fieldset className="field">
            <legend>
              {t('Users')} <span className="muted">{t('required')}</span>
            </legend>
            {values.users.map((user) => (
              <div key={user.id} className="option">
                <Name user={user} />
                <Button
                  aria-label={t('Remove {name}', { name: user.full_name || String(user.id) })}
                  onClick={() =>
                    setFieldValue(
                      'users',
                      values.users.filter(({ id }) => id !== user.id)
                    )
                  }
                >
                  {t('Remove')}
                </Button>
              </div>
            ))}
            {choosing ? (
              <CustomerList
                key={values.users.length}
                onPick={(picked) => {
                  setChoosing(false);
                  if (!values.users.some(({ id }) => id === picked.id))
                    setFieldValue('users', [...values.users, picked]);
                }}
              />
            ) : (
              <Button onClick={() => setChoosing(true)}>{t('Add another user')}</Button>
            )}
            {touched.users && errors.users && (
              <span className="error" role="alert">
                {t(errors.users)}
              </span>
            )}
          </fieldset>
          <TextField area name="message" label={t('Message')} required />
          <TextField
            name="photo_url"
            label={t('Photo address')}
            dir="ltr"
            hint={t('A web address or a Telegram file ID')}
          />
          <p className="muted">
            {t('For a whole group, such as everyone whose service ended, use a campaign.')}{' '}
            <Link className="link" to="/campaigns/new">
              {t('Send campaign')}
            </Link>
          </p>
        </>
      )}
    </FormPanel>
  );
};

export default MessageForm;
