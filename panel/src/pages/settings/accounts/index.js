import { m } from 'ui/i18n';
import { ListWithForm } from 'ui/List';
import BankForm from './BankForm';
import { bankList } from './list';

const AccountsTab = () => (
  <ListWithForm list={bankList} add={m('New payment account')} Form={BankForm} />
);

export default AccountsTab;
