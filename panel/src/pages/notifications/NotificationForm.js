import { useState } from 'react';
import * as yup from 'yup';
import HttpService from 'components/httpService';
import { accountOption } from 'pages/orders/actions';
import { named } from 'pages/payments/PaymentForm';
import { CustomerField } from 'ui/CustomerField';
import { refreshAll } from 'ui/data';
import { CheckField, NumberField, SelectField, TextField } from 'ui/fields';
import { timeLeft } from 'ui/format';
import { m, t } from 'ui/i18n';
import { unsure } from 'ui/errors';
import { notify } from 'ui/kit';
import { FormPanel } from 'ui/Panel';
import { NOTIFICATION_STATUSES, TYPES } from './list';

export const ENGINES = [
  { id: 'telegram', name: m('Telegram') },
  { id: 'email', name: m('Email') },
  { id: 'sms', name: m('SMS') }
];

const isJson = (text) => {
  if (!text?.trim()) return true;
  try {
    return typeof JSON.parse(text) === 'object';
  } catch {
    return false;
  }
};

export const messageFields = {
  message: yup.string().trim().required(m('Write a message.')),
  photo_url: yup.string().nullable().max(400, m('At most 400 characters.'))
};

const schema = yup.object({
  ...messageFields,
  user_id: yup.number().nullable().required(m('Choose a customer.')),
  level: yup.number().typeError(m('Enter a whole number.')).required(m('Enter a whole number.')),
  keyboard: yup.string().nullable().test('json', m('This is not valid JSON.'), isJson)
});

const EMPTY = {
  user_id: null,
  account_id: null,
  message: '',
  photo_url: '',
  approve: true,
  status: 'pending',
  type: 'general',
  engine: 'telegram',
  level: 0,
  keyboard: ''
};

/** A message to one customer, or a change of a saved one. */
const NotificationForm = ({ notification, customer, onClose }) => {
  const [user, setUser] = useState(customer || null);
  const save = (values) => {
    const { status, ...rest } = values;
    const body = {
      ...rest,
      // left out when it is not changed: the message may have been sent since the form was opened
      ...(status !== notification?.status && { status }),
      photo_url: values.photo_url?.trim() || null,
      keyboard: values.keyboard?.trim() || null
    };
    const request = notification
      ? HttpService().put(`notifications/${notification.id}`, body)
      : HttpService()
          .post('notifications', body)
          .catch(
            unsure(
              m(
                'No clear answer from the server. Check the list before you try again: it may be sent already.'
              )
            )
          );
    return request.then(() => {
      notify(notification ? t('Saved.') : t('The notification is created.'));
      refreshAll();
    });
  };
  return (
    <FormPanel
      title={notification ? t('Edit notification') : t('New notification')}
      initial={
        // from the page of a customer it waits, until the admin ticks the box
        notification || { ...EMPTY, user_id: customer?.id || null, approve: !customer }
      }
      schema={schema}
      save={save}
      submit={({ approve }) => (notification || !approve ? t('Save') : t('Send'))}
      onClose={onClose}
    >
      {({ errors, setFieldValue }) => (
        <>
          <CustomerField
            name="user_id"
            label={t('User')}
            required
            disabled={Boolean(notification)}
            onPick={(picked) => {
              setUser(picked);
              setFieldValue('account_id', null);
            }}
          />
          {!notification && (
            <SelectField
              name="account_id"
              label={t('Account')}
              empty={t('None')}
              disabled={!user}
              options={(user?.accounts || []).map((account) => {
                const { id, name } = accountOption(account);
                return { id, name: `${name}, ${timeLeft(account).text}` };
              })}
            />
          )}
          <TextField area name="message" label={t('Message')} required />
          <TextField
            name="photo_url"
            label={t('Photo address')}
            dir="ltr"
            hint={t('A web address or a Telegram file ID')}
          />
          <CheckField
            name="approve"
            label={t('Approve and send')}
            hint={t('Without this it waits here and is not sent')}
          />
          <details open={Boolean(notification || errors.level || errors.keyboard)}>
            <summary>{t('Advanced')}</summary>
            <SelectField name="status" label={t('Status')} options={named(NOTIFICATION_STATUSES)} />
            <SelectField name="type" label={t('Type')} options={named(TYPES)} />
            <SelectField name="engine" label={t('Engine')} options={named(ENGINES)} />
            <NumberField name="level" label={t('Level')} />
            <TextField area name="keyboard" label={t('Keyboard (JSON)')} dir="ltr" />
          </details>
        </>
      )}
    </FormPanel>
  );
};

export default NotificationForm;
