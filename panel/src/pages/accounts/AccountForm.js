import { useState } from 'react';
import dayjs from 'dayjs';
import * as yup from 'yup';
import HttpService from 'components/httpService';
import config from 'config';
import { CustomerField } from 'ui/CustomerField';
import { refreshAll } from 'ui/data';
import { CheckField, DateField, NumberField, SelectField, TextField } from 'ui/fields';
import { days, timeLeft } from 'ui/format';
import { m, t } from 'ui/i18n';
import { notify } from 'ui/kit';
import { FormPanel } from 'ui/Panel';
import { Quick, SizeField, useZones } from 'ui/pickers';
import {
  convertByteToInt,
  convertToByte,
  emailGenerator,
  getExpireTime,
  parseServerTime,
  uuidGenerator
} from 'utils';

const schema = yup.object({
  user_id: yup.number().nullable().required(m('Choose a customer.')),
  data_limit: yup
    .number()
    .transform((value, typed) => (typed === '' ? 0 : value))
    .typeError(m('Enter a number of GB.')),
  expired_at: yup.string().nullable().required(m('Choose an end date.')),
  ip_limit: yup
    .number()
    .typeError(m('Enter a whole number, 0 is unlimited.'))
    .required(m('Enter a whole number, 0 is unlimited.')),
  host_zone_id: yup.number().nullable().required(m('Choose a zone.')),
  uuid: yup.string().required(m('The UUID is required.')),
  email: yup.string().required(m('The client ID is required.'))
});

const emptyAccount = (customer) => ({
  user_id: customer?.id || null,
  enable: true,
  data_limit: 0,
  expired_at: getExpireTime(config.defaultExpireAt || 30),
  ip_limit: 0,
  host_zone_id: null,
  user_title: '',
  service_title: '',
  uuid: uuidGenerator(),
  email: emailGenerator()
});

const editedAccount = (account) => ({
  ...account,
  data_limit: Number(convertByteToInt(account.data_limit || 0).toFixed(3)),
  expired_at: parseServerTime(account.expired_at)?.toISOString() ?? null,
  ip_limit: account.ip_limit ?? 0,
  user_title: account.user_title ?? '',
  service_title: account.service_title ?? ''
});

/** A new account (for `customer`), or a change of `account`. */
const AccountForm = ({ account, customer, onClose }) => {
  const [initial] = useState(() => (account ? editedAccount(account) : emptyAccount(customer)));
  const zones = useZones();
  // on a running account the short ways add to its end, so that no paid day is lost
  const end = parseServerTime(account?.expired_at);
  const runs = Boolean(end?.isAfter(dayjs()));

  const save = (values) => {
    const body = {
      ...values,
      ip_limit: Number(values.ip_limit),
      data_limit: Math.round(convertToByte(Number(values.data_limit) || 0))
    };
    // only what was changed here: days or data may have been added since the form was opened
    const change = (now) => ({
      ...editedAccount(now),
      data_limit: now.data_limit || 0, // not rounded by a change of something else
      ...Object.fromEntries(
        Object.entries(body).filter(([name]) => String(values[name]) !== String(initial[name]))
      )
    });
    const request = account
      ? HttpService()
          .get(`accounts/${account.id}`)
          .then(({ data }) => HttpService().put(`accounts/${account.id}`, change(data)))
      : HttpService().post('accounts', body);
    return request.then(() => {
      notify(account ? t('Saved.') : t('The account is created.'));
      refreshAll();
    });
  };

  return (
    <FormPanel
      title={account ? t('Edit account') : t('New account')}
      initial={initial}
      schema={schema}
      save={save}
      submit={account ? t('Save') : t('Create account')}
      onClose={onClose}
    >
      {({ values, errors, setFieldValue }) => (
        <>
          {!account && <CustomerField name="user_id" label={t('Customer')} required />}
          <CheckField name="enable" label={t('Active')} />
          <SizeField name="data_limit" label={t('Data limit, GB')} />
          <DateField
            time
            name="expired_at"
            label={t('End date')}
            required
            hint={values.expired_at && timeLeft(values).text}
          />
          <Quick
            label={t('End date')}
            options={[1, 3, 7, 30, 60, 90, 180].map((count) => [
              count,
              runs ? `+${days(count)}` : days(count)
            ])}
            onPick={(count) =>
              setFieldValue('expired_at', (runs ? end : dayjs()).add(count, 'day').toISOString())
            }
          />
          {runs && <p className="muted">{t('These add to the current end date.')}</p>}
          <NumberField name="ip_limit" label={t('IP limit')} hint={t('0 is unlimited')} required />
          <SelectField
            name="host_zone_id"
            label={t('Zone')}
            required
            empty={t('Choose a zone')}
            options={zones}
          />
          <TextField name="user_title" label={t('User title')} />
          <TextField name="service_title" label={t('Service title')} />
          <details open={!account || Boolean(errors.uuid || errors.email)}>
            <summary>{t('Advanced')}</summary>
            <TextField name="uuid" label={t('UUID')} required dir="ltr" />
            <TextField name="email" label={t('Client ID')} required dir="ltr" />
            {account && (
              <p className="error">
                {t('Changing these breaks the link the customer already has.')}
              </p>
            )}
          </details>
        </>
      )}
    </FormPanel>
  );
};

export default AccountForm;
