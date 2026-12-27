import { useGet } from 'ui/data';
import { dayOf, id, num } from 'ui/format';
import { t } from 'ui/i18n';
import { Amount, statusText } from 'ui/kit';
import { getOrderNetAmount, summarizeCustomerContext } from './user_info/customerStats';

/** The orders of a customer, the newest change first; none are read without a customer. */
export const useOrdersOf = (userId) =>
  useGet(userId ? 'orders' : null, { user_id: userId, sort: '-modified' }).data?.orders;

/** What an admin should know about the customer of a form. `user` is the full record. */
const CustomerContext = ({ user, orders }) => {
  const { activeAccounts, totalAccounts, totalSpent, lastPurchase } = summarizeCustomerContext({
    user,
    orders
  });
  return (
    <div className="context">
      <p>
        <span>
          {t('Balance')} <b>{<Amount value={user.balance || 0} />}</b>
        </span>
        <span>
          {t('Active accounts')} <b>{`${num(activeAccounts)} / ${num(totalAccounts)}`}</b>
        </span>
        {orders && (
          <>
            <span>
              {t('Orders')} <b>{num(orders.length)}</b>
            </span>
            <span>
              {t('Spent')} <b>{num(totalSpent)}</b>
            </span>
            <span>
              {t('Last purchase')}{' '}
              <b>
                {lastPurchase
                  ? `${dayOf(lastPurchase.date)}, ${num(lastPurchase.netAmount)}`
                  : t('none yet')}
              </b>
            </span>
          </>
        )}
      </p>
      {orders?.length > 0 && (
        <details>
          <summary>{t('Previous orders')}</summary>
          {orders.map((order) => (
            <p key={order.id} className="line">
              <span>
                {id(order.id)} {order.service?.name || t('Custom plan')}
              </span>
              <span>{num(getOrderNetAmount(order))}</span>
              <span>{statusText(order.status)}</span>
              <span className="muted">{dayOf(order.modified_at)}</span>
            </p>
          ))}
        </details>
      )}
    </div>
  );
};

export default CustomerContext;
