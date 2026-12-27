import { useState } from 'react';
import { useGet } from 'ui/data';
import { num } from 'ui/format';
import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { List } from 'ui/List';
import AccountForm from './AccountForm';
import { accountList } from './list';

const Counts = () => {
  const { data } = useGet('accounts/report', undefined, { every: 30000 });
  if (!data) return null;
  return (
    <p className="counts">
      <span>
        <b>{num(data.active)}</b> {t('Active')}
      </span>
      <span>
        <b>{num(data.total - data.active)}</b> {t('Disabled')}
      </span>
      <span>
        <b>{num(data.total)}</b> {t('Total')}
      </span>
      <span className="muted small">
        {t('Test accounts are left out. Refreshed every 30 seconds.')}
      </span>
    </p>
  );
};

const Accounts = () => {
  const [adding, setAdding] = useState(false);
  return (
    <div className="ui">
      <List
        list={accountList}
        head={<Counts />}
        actions={
          <Button kind="pri" onClick={() => setAdding(true)}>
            {t('New account')}
          </Button>
        }
      />
      {adding && <AccountForm onClose={() => setAdding(false)} />}
    </div>
  );
};

export default Accounts;
