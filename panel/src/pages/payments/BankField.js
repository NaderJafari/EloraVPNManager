import { useGet } from 'ui/data';
import { SelectField } from 'ui/fields';
import { t } from 'ui/i18n';
import { formatPaymentAccountLabel } from './add_edit/discountUtils';

export const useBanks = () => useGet('/payment-accounts').data?.payment_accounts || [];

const BankField = ({ name, label, empty, ...props }) => {
  const banks = useBanks();
  return (
    <SelectField
      name={name}
      label={label}
      empty={empty || t('Any')}
      options={banks.map((bank) => ({ id: bank.id, name: formatPaymentAccountLabel(bank) }))}
      {...props}
    />
  );
};

export const BankName = ({ value }) => {
  const bank = useBanks().find(({ id }) => String(id) === String(value));
  return <bdi>{bank ? bank.bank_name || formatPaymentAccountLabel(bank) : `#${value}`}</bdi>;
};

export default BankField;
