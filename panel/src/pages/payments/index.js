import { useState } from 'react';
import OrderForm from 'pages/orders/OrderForm';
import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { List } from 'ui/List';
import { paymentList } from './list';
import PaymentForm from './PaymentForm';

const Payments = () => {
  const [adding, setAdding] = useState(null);
  const close = () => setAdding(null);
  return (
    <div className="ui">
      <List
        list={paymentList}
        actions={
          <>
            <Button onClick={() => setAdding('order')}>{t('New order with payment')}</Button>
            <Button kind="pri" onClick={() => setAdding('payment')}>
              {t('New payment')}
            </Button>
          </>
        }
      />
      {adding === 'payment' && <PaymentForm onClose={close} />}
      {adding === 'order' && <OrderForm withPayment onClose={close} />}
    </div>
  );
};

export default Payments;
