import { useState } from 'react';
import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { List } from 'ui/List';
import { transactionList } from './list';
import TransactionForm from './TransactionForm';

const Transactions = () => {
  const [adding, setAdding] = useState(false);
  return (
    <div className="ui">
      <List
        list={transactionList}
        actions={
          <Button kind="pri" onClick={() => setAdding(true)}>
            {t('New transaction')}
          </Button>
        }
      />
      {adding && <TransactionForm onClose={() => setAdding(false)} />}
    </div>
  );
};

export default Transactions;
