import { useState } from 'react';
import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { List } from 'ui/List';
import { orderList } from './list';
import OrderForm from './OrderForm';

const Orders = () => {
  const [adding, setAdding] = useState(false);
  return (
    <div className="ui">
      <List
        list={orderList}
        actions={
          <Button kind="pri" onClick={() => setAdding(true)}>
            {t('New order')}
          </Button>
        }
      />
      {adding && <OrderForm onClose={() => setAdding(false)} />}
    </div>
  );
};

export default Orders;
