import * as yup from 'yup';
import HttpService from 'components/httpService';
import { refreshAll, useGet } from 'ui/data';
import { CheckField, NumberField, TextField } from 'ui/fields';
import { days, num } from 'ui/format';
import { unsure } from 'ui/errors';
import { m, t } from 'ui/i18n';
import { Note, notify } from 'ui/kit';
import { FormPanel } from 'ui/Panel';
import { Quick } from 'ui/pickers';

// an empty field counts as zero
const whole = (most, text) =>
  yup
    .number()
    .transform((value, typed) => (typed === '' ? 0 : value))
    .typeError(m('Enter a whole number.'))
    .integer(m('Enter a whole number.'))
    .max(most, text);

const schema = yup.object({
  days: whole(3650, m('At most 3650 days.')),
  percent: whole(1000, m('At most 1000 percent.')).test(
    'something',
    m('Add days or data.'),
    (value, { parent }) => Boolean(value || parent.days)
  ),
  text: yup.string().max(3000, m('Use at most 3000 characters.')),
  sure: yup.boolean().oneOf([true], m('Tick the box to confirm.'))
});

/** More time or data for everybody at once, for example after a server was down. */
const ExtendAll = ({ onClose }) => {
  const active = useGet('accounts/report').data?.active;
  const save = ({ days: count, percent, text }) =>
    HttpService()
      .put('accounts/bulk_extend', null, {
        params: {
          extend_day: count || 0,
          extend_data_limit_percent: percent || 0,
          pre_message_text: text.trim() ? `${text.trim()}\n\n` : ''
        }
      })
      .then(({ data }) => {
        notify(t('{total} active accounts are extended.', { total: num(data.total) }));
        refreshAll();
      })
      .catch(
        // the server may still be working on it: a second try would extend everybody twice
        unsure(
          m(
            'No clear answer from the server. Look at a few accounts before you try again: they may be extended already.'
          )
        )
      );
  return (
    <FormPanel
      title={t('Extend all active accounts')}
      initial={{ days: 1, percent: '', text: '', sure: false }}
      schema={schema}
      save={save}
      submit={t('Extend all')}
      bad
      onClose={onClose}
    >
      {({ setFieldValue }) => (
        <>
          <NumberField name="days" label={t('Days to add')} hint={t('0 to 3650')} />
          <Quick
            label={t('Days to add')}
            options={[1, 2, 3, 7].map((count) => [count, days(count)])}
            onPick={(count) => setFieldValue('days', count)}
          />
          <NumberField
            decimal
            name="percent"
            label={t('Extra data, percent of what is left')}
            hint={t('0 to 1000')}
          />
          <TextField
            area
            name="text"
            label={t('Text before the message')}
            hint={t('Each customer gets a message with what was added.')}
          />
          <Note red>
            {active === undefined
              ? t('This changes every active account and sends each customer a message.')
              : t('This changes {total} active accounts and sends each customer a message.', {
                  total: num(active)
                })}{' '}
            {t('Test accounts and accounts that are off do not change. It cannot be undone.')}
          </Note>
          <CheckField name="sure" label={t('I want to extend every active account')} />
        </>
      )}
    </FormPanel>
  );
};

export default ExtendAll;
