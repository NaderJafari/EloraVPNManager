import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import AccountForm from 'pages/accounts/AccountForm';
import { useOrdersOf } from 'pages/components/CustomerContext';
import NotificationForm from 'pages/notifications/NotificationForm';
import { notificationRow } from 'pages/notifications/list';
import OrderForm from 'pages/orders/OrderForm';
import { finalPrice, orderRow } from 'pages/orders/list';
import { waitsAsReserve } from 'pages/orders/rules';
import { amountOf, paymentRow } from 'pages/payments/list';
import TransactionForm from 'pages/transactions/TransactionForm';
import { transactionRow } from 'pages/transactions/list';
import { workOf } from 'pages/waiting/useWork';
import HttpService from 'components/httpService';
import { Contact } from 'ui/CustomerField';
import { refreshAll, useGet } from 'ui/data';
import { Confirm } from 'ui/Dialog';
import { dayOf, id as numberOf, num, timeLeft, usage, userName, waited } from 'ui/format';
import { ltr, t } from 'ui/i18n';
import { Bar, Button, Chip, copyText, Facts, Name, notify, Row, Two } from 'ui/kit';
import { Loaded } from 'ui/Record';
import { useZones } from 'ui/pickers';
import { useTitle } from 'ui/title';
import { UserState } from './list';
import SettleDebt, { SettleButton } from './SettleDebt';
import UserForm from './UserForm';

const SHOWN = 4;
const HISTORY = 6;

const WAITS = {
  payment: (payment) => t('Top-up of {amount} Toman to check', { amount: num(amountOf(payment)) }),
  unpaid: (order) =>
    t('Order {id} is not paid, {amount} Toman', {
      id: numberOf(order.id),
      amount: num(finalPrice(order))
    }),
  stuck: (order) => t('Order {id} is paid but not delivered', { id: numberOf(order.id) })
};

/** What waits for an admin at this customer, as on the Waiting page. */
const Waits = ({ orders, pending }) => {
  const having = (status) => {
    const found = orders.filter((order) => order.status === status);
    return { orders: found, total: found.length };
  };
  const { items } = workOf({
    topups: pending,
    open: having('OPEN'),
    pending: having('PENDING'),
    paid: having('PAID')
  });
  return items.map(({ kind, at, payment, order }) => (
    <div className="call" key={`${kind}${(payment || order).id}`}>
      <span>
        <strong>{WAITS[kind](payment || order)}</strong>
        <br />
        {t('waiting for {time}', { time: waited(at) })}
      </span>
      <Button to={payment ? `/payments/${payment.id}` : `/orders/${order.id}`}>{t('Open')}</Button>
    </div>
  ));
};

const Accounts = ({ accounts, orders, onSell }) => {
  const zones = useZones();
  if (!accounts.length) return <p className="muted">{t('No account yet.')}</p>;
  return (
    <div className="scroll">
      <table className="table">
        <thead>
          <tr>
            {[t('Service'), t('Usage'), t('Time left'), t('Zone')].map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
            <th scope="col">
              <span className="hidden">{t('Actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((account) => (
            <tr key={account.id}>
              <td>
                <Two
                  sub={
                    <>
                      {numberOf(account.id)} <bdi>{account.email}</bdi>
                    </>
                  }
                >
                  <Link className="link" to={`/accounts/${account.id}`}>
                    <bdi>{account.service_title || t('Account')}</bdi>
                  </Link>
                </Two>
              </td>
              <td data-label={t('Usage')}>
                {usage(account)}
                {account.data_limit > 0 && <Bar percent={account.used_traffic_percent} />}
              </td>
              <td data-label={t('Time left')}>
                {!account.enable && <Chip>{t('Off')}</Chip>} {timeLeft(account).text}{' '}
                {account.auto_renew_service_id != null && <Chip>{t('Automatic renewal')}</Chip>}
              </td>
              <td data-label={t('Zone')}>
                <bdi>{zones.find(({ id }) => id === account.host_zone_id)?.name}</bdi>
              </td>
              <td className="num">
                <div className="actions">
                  {!orders?.some(
                    (order) => order.account_id === account.id && waitsAsReserve(order)
                  ) && (
                    <Button onClick={() => onSell(account)}>
                      {account.enable ? t('Sell a reserve') : t('Renew')}
                    </Button>
                  )}
                  <Button
                    onClick={() =>
                      copyText(account.subscription_url, t('Subscription link copied.'))
                    }
                  >
                    {t('Copy link')}
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/** The first few rows of a list, and a way to all of them. */
const Part = ({ heading, rows, total, all, none, rowOf }) => (
  <section>
    <h2>{heading}</h2>
    {rows?.map((row) => (
      <Row key={row.id} {...rowOf(row)} />
    ))}
    {rows && !rows.length && <p className="muted">{none}</p>}
    {total > rows?.length && (
      <div className="actions">
        <Button to={all}>{t('Show all {total}', { total: num(total) })}</Button>
      </div>
    )}
  </section>
);

const Details = ({ user }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(null);
  const [account, setAccount] = useState(null);
  const close = () => setOpen(null);
  const of = { user_id: user.id };
  const orders = useOrdersOf(user.id);
  const pending = useGet('payments', { ...of, status: 'PENDING', limit: 100 }).data;
  const payments = useGet('payments', { ...of, sort: '-created', limit: SHOWN }).data;
  const messages = useGet('notifications', { ...of, sort: '-created', limit: SHOWN }).data;
  const history = useGet(`users/${user.id}/statement`).data?.rows;

  const sell = (chosen) => {
    setAccount(chosen);
    setOpen('order');
  };
  const remove = () =>
    HttpService()
      .delete(`users/${user.id}`)
      .then(() => {
        notify(t('The user is deleted.'));
        navigate('/users');
        refreshAll();
      });

  return (
    <>
      <div className="top">
        <div>
          <h1>
            <Name user={user} />
          </h1>
          <Contact user={user} />
          <span className="muted">
            {' · '}
            {t('joined {day}', { day: dayOf(user.created_at) })}
            {' · '}
            {t('Username')}: {ltr(user.username)}
          </span>{' '}
          {(user.banned || !user.enable) && <UserState user={user} />}
        </div>
        <div>
          <div className={user.balance < 0 ? 'big bad' : 'big'}>{num(user.balance)}</div>
          <span className="muted">
            {user.balance < 0 ? t('Toman of debt') : t('Toman balance')}
          </span>
        </div>
      </div>
      <div className="actions">
        <Button kind="pri" onClick={() => sell(null)}>
          {t('New order')}
        </Button>
        <Button onClick={() => setOpen('account')}>{t('New account')}</Button>
        <Button onClick={() => setOpen('money')}>{t('Add or take money')}</Button>
        <SettleButton user={user} onClick={() => setOpen('settle')} />
        <Button onClick={() => setOpen('message')}>{t('Send notification')}</Button>
        <Button to={`/users/${user.id}/statement`}>{t('Statement')}</Button>
        <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
        <Button kind="del" onClick={() => setOpen('delete')}>
          {t('Delete')}
        </Button>
      </div>
      {orders && pending && (
        <Waits orders={orders} pending={{ payments: pending.payments, total: pending.total }} />
      )}
      <h2>{t('Accounts')}</h2>
      <Accounts accounts={user.accounts || []} orders={orders} onSell={sell} />
      <div className="half">
        <section>
          <Part
            heading={t('Balance history')}
            rows={history && [...history].reverse().slice(0, HISTORY)}
            none={t('No money has moved yet.')}
            rowOf={(row) => ({
              ...transactionRow(row),
              subRight: t('balance {amount}', { amount: num(row.balance) })
            })}
          />
          <div className="actions">
            <Button to={`/users/${user.id}/statement`}>{t('Full statement')}</Button>
          </div>
        </section>
        <div>
          <Part
            heading={t('Orders')}
            rows={orders?.slice(0, SHOWN)}
            total={orders?.length}
            all={`/orders?user_id=${user.id}`}
            none={t('No orders yet.')}
            rowOf={orderRow}
          />
          <Part
            heading={t('Payments')}
            rows={payments?.payments}
            total={payments?.total}
            all={`/payments?user_id=${user.id}`}
            none={t('No payments yet.')}
            rowOf={paymentRow}
          />
          <Part
            heading={t('Messages')}
            rows={messages?.notifications}
            total={messages?.total}
            all={`/notifications?user_id=${user.id}`}
            none={t('No messages yet.')}
            rowOf={notificationRow}
          />
          <section>
            <h2>{t('Invites')}</h2>
            <Facts
              rows={[
                [
                  t('Referred by'),
                  user.referral_user_id ? (
                    <Link className="link" to={`/users/${user.referral_user_id}`}>
                      <bdi>{user.referrer_name || numberOf(user.referral_user_id)}</bdi>
                    </Link>
                  ) : (
                    t('Nobody')
                  )
                ],
                [
                  t('Friends invited'),
                  user.invited_count > 0 ? (
                    <Link className="link" to={`/users?referral_user_id=${user.id}`}>
                      {num(user.invited_count)}
                    </Link>
                  ) : (
                    num(0)
                  )
                ],
                [t('Bonus'), num(user.bonus_total)],
                [t('Spent'), num(user.total_spent)],
                [t('Paid in total'), num(user.total_paid)]
              ]}
            />
          </section>
        </div>
      </div>
      {open === 'order' && (
        <OrderForm key={account?.id} customer={user} account={account} onClose={close} />
      )}
      {open === 'account' && <AccountForm customer={user} onClose={close} />}
      {open === 'money' && <TransactionForm customer={user} onClose={close} />}
      {open === 'settle' && <SettleDebt user={user} onClose={close} />}
      {open === 'message' && <NotificationForm customer={user} onClose={close} />}
      {open === 'edit' && <UserForm user={user} onClose={close} />}
      {open === 'delete' && (
        <Confirm
          title={t('Delete {name}?', { name: userName(user) })}
          ok={t('Delete')}
          bad
          run={remove}
          onClose={close}
        >
          {t(
            'This cannot be undone. A customer with orders, payments or transactions cannot be deleted: turn them off instead.'
          )}
        </Confirm>
      )}
    </>
  );
};

const Customer = () => {
  const { id } = useParams();
  const user = useGet(`users/${id}`);
  useTitle(user.data ? userName(user.data) : numberOf(id));
  return (
    <div className="ui">
      <Loaded state={user} missing={t('This customer does not exist')} back="/users">
        {(data) => <Details key={data.id} user={data} />}
      </Loaded>
    </div>
  );
};

export default Customer;
