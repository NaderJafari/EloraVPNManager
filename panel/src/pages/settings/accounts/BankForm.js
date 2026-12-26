import * as yup from 'yup';
import { CustomerField } from 'ui/CustomerField';
import { CheckField, NumberField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { FormPanel, saveRecord } from 'ui/Panel';
import { latinDigits } from 'utils/latinDigits';
import { optionalBonusNumber, toNullableInt } from './bonusFields';

// people copy a card number with spaces or dashes in it
const plainCard = (value) => latinDigits(value || '').replace(/[\s-]/g, '');

const limit = yup
  .number()
  .typeError(m('Enter a whole number.'))
  .required(m('Enter a whole number.'));

const edit = yup.object({
  owner_name: yup.string().trim().required(m('Enter the first name.')),
  owner_family: yup.string().trim().required(m('Enter the family name.')),
  bank_name: yup.string().trim().required(m('Enter the name of the bank.')),
  card_number: yup
    .string()
    .required(m('Enter the card number.'))
    .test('card', m('A card number has exactly 16 digits.'), (value) =>
      /^\d{16}$/.test(plainCard(value))
    ),
  account_number: yup.string().nullable().max(24, m('Use at most 24 characters.')),
  min_payment_for_bot: limit,
  max_daily_transactions: limit,
  min_payment_amount: limit,
  max_daily_amount: limit,
  bonus_threshold: optionalBonusNumber(Number.MAX_SAFE_INTEGER),
  bonus_percent: optionalBonusNumber(100)
});
// the server refuses a new account without a user
const create = edit.shape({ user_id: yup.number().nullable().required(m('Choose a customer.')) });

const EMPTY = {
  user_id: null,
  owner_name: '',
  owner_family: '',
  bank_name: '',
  card_number: '',
  account_number: '',
  shaba: '',
  min_payment_for_bot: 0,
  max_daily_transactions: 100,
  min_payment_amount: 0,
  max_daily_amount: 1000000000,
  bonus_threshold: '',
  bonus_percent: '',
  payment_notice: '',
  enable: true
};

const save = (values) =>
  saveRecord('payment-accounts', {
    ...values,
    card_number: plainCard(values.card_number),
    // the server allows each number once, and an empty text counts as one
    account_number: values.account_number?.trim() || null,
    shaba: values.shaba?.trim() || null,
    bonus_threshold: toNullableInt(values.bonus_threshold),
    bonus_percent: toNullableInt(values.bonus_percent)
  });

const BankForm = ({ account, onClose }) => (
  <FormPanel
    title={account ? t('Edit payment account') : t('New payment account')}
    initial={account || EMPTY}
    schema={account ? edit : create}
    save={save}
    submit={account ? t('Save') : t('Create account')}
    onClose={onClose}
  >
    <TextField name="owner_name" label={t('First name of the owner')} required />
    <TextField name="owner_family" label={t('Family name of the owner')} required />
    <TextField name="bank_name" label={t('Bank')} required />
    <TextField
      name="card_number"
      label={t('Card number')}
      dir="ltr"
      inputMode="numeric"
      hint={t('Exactly 16 digits')}
      required
    />
    <TextField
      name="account_number"
      label={t('Account number')}
      dir="ltr"
      hint={t('At most 24 characters')}
    />
    <TextField name="shaba" label={t('Shaba number')} dir="ltr" />
    <CustomerField name="user_id" label={t('Customer')} required={!account} />
    <h2>{t('Limits for the bot')}</h2>
    <NumberField
      name="min_payment_for_bot"
      label={t('For customers who have paid at least, Toman')}
    />
    <NumberField name="max_daily_transactions" label={t('Most payments a day')} />
    <NumberField name="min_payment_amount" label={t('Least amount of a payment, Toman')} />
    <NumberField name="max_daily_amount" label={t('Most money a day, Toman')} />
    <h2>{t('Top-up bonus')}</h2>
    <NumberField
      name="bonus_threshold"
      label={t('Bonus above, Toman')}
      hint={t('Top-ups above this amount earn the bonus. Leave empty for no bonus.')}
    />
    <NumberField
      decimal
      name="bonus_percent"
      label={t('Bonus percent')}
      hint={t('Whole number from 0 to 100.')}
    />
    <TextField
      name="payment_notice"
      label={t('Notice for the customer')}
      area
      hint={t('The bot shows it with the card number.')}
    />
    <CheckField name="enable" label={t('Enabled')} hint={t('Customers can pay into it')} />
  </FormPanel>
);

export default BankForm;
