import { useState } from 'react';
import { useGet } from 'ui/data';
import { num } from 'ui/format';
import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { List } from 'ui/List';
import AccountForm from './AccountForm';
import ExtendAll from './ExtendAll';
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
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  return (
    <div className="ui">
      <List
        list={accountList}
        head={<Counts />}
        actions={
          <>
            <Button onClick={() => setOpen('extend')}>{t('Extend all active accounts')}</Button>
            <Button kind="pri" onClick={() => setOpen('new')}>
              {t('New account')}
            </Button>
          </>
        }
      />
      {open === 'new' && <AccountForm onClose={close} />}
      {open === 'extend' && <ExtendAll onClose={close} />}
    </div>
  );
};

export default Accounts;
