import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import HttpService from 'components/httpService';
import OrderForm from 'pages/orders/OrderForm';
import { orderRow } from 'pages/orders/list';
import { waitsAsReserve } from 'pages/orders/rules';
import { userRow } from 'pages/search';
import { refreshAll, useGet } from 'ui/data';
import { unsure } from 'ui/errors';
import { Confirm } from 'ui/Dialog';
import { days, id as numberOf, num, timeLeft, usage, when } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Bar, Button, copyText, Facts, notify, notifyError, OnOff, Row } from 'ui/kit';
import { useZones } from 'ui/pickers';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import AccountForm from './AccountForm';
import { period } from './list';
import { withMoreDays } from './rows';

const AddTime = ({ account }) => {
  const { id } = account;
  const [adding, setAdding] = useState(0);
  const add = (count) => {
    setAdding(count);
    // read again first: the traffic and the end may have changed since the page was opened
    HttpService()
      .get(`accounts/${id}`)
      .then(({ data }) =>
        HttpService()
          .put(`accounts/${id}`, withMoreDays(data, count))
          .catch(
            unsure(
              m(
                'No clear answer from the server. Check the end date before you try again: the days may be added already.'
              )
            )
          )
      )
      .then(() => {
        notify(t('{days} added. No order was made.', { days: days(count) }));
        refreshAll();
      })
      .catch(notifyError)
      .finally(() => setAdding(0));
  };
  return (
    <>
      <h3>{t('Add time')}</h3>
      {!account.enable && withMoreDays(account, 1).enable && (
        <p className="muted">{t('This account is off. Adding days turns it on.')}</p>
      )}
      <div className="actions">
        {[1, 3, 7].map((count) => (
          <Button
            key={count}
            busy={adding === count}
            disabled={Boolean(adding)}
            onClick={() => add(count)}
          >
            +{days(count)}
          </Button>
        ))}
      </div>
    </>
  );
};

const Details = ({ account }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const user = useGet(`users/${account.user_id}`).data;
  const orders = useGet('orders', { account_id: account.id, sort: '-created' }).data?.orders;
  const zone = useZones().find(({ id }) => id === account.host_zone_id);
  const reserve = orders?.find(waitsAsReserve);
  // not the price: 0 is one, and a deleted service leaves it behind
  const renews = account.auto_renew_service_id != null;

  const remove = () =>
    HttpService()
      .delete(`accounts/${account.id}`)
      .then(() => {
        notify(t('The account is deleted.'));
        navigate('/accounts');
        refreshAll();
      });
  const reset = () =>
    HttpService()
      .post(`accounts/${account.id}/reset_traffic`)
      .then(() => {
        notify(t('The used traffic is 0 again.'));
        refreshAll();
      });
  const stopRenewal = () =>
    HttpService()
      .delete(`accounts/${account.id}/auto_renew`)
      .then(() => refreshAll());

  return (
    <>
      <Record
        title={t('Account {id}', { id: numberOf(account.id) })}
        sub={
          <>
            <bdi>{account.service_title}</bdi> <OnOff on={account.enable} />
          </>
        }
        big={usage(account)}
        body={
          <>
            {account.data_limit > 0 && <Bar percent={account.used_traffic_percent} />}
            <p>
              {timeLeft(account).text}
              <br />
              <span className="muted">{period(account)}</span>
            </p>
          </>
        }
        actions={
          <>
            {user && orders && !reserve && (
              <Button kind="pri" onClick={() => setOpen('order')}>
                {account.enable ? t('Sell a reserve') : t('Renew')}
              </Button>
            )}
            <Button
              onClick={() => copyText(account.subscription_url, t('Subscription link copied.'))}
            >
              {t('Copy link')}
            </Button>
            <Button to={`/accounts/${account.id}/usage`}>{t('Usage')}</Button>
            <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
            <Button onClick={() => setOpen('reset')}>{t('Reset traffic')}</Button>
            {renews && (
              <Button onClick={() => setOpen('renewal')}>{t('Turn off automatic renewal')}</Button>
            )}
            <Button kind="del" onClick={() => setOpen('delete')}>
              {t('Delete')}
            </Button>
          </>
        }
        extra={account.expired_at && <AddTime account={account} />}
        sections={[
          [t('Belongs to'), user && <Row {...userRow(user)} />],
          reserve && [t('Reserve'), <Row key="reserve" {...orderRow(reserve)} />],
          [
            t('Orders of this account'),
            <div key="orders">
              {orders
                ?.filter((order) => order !== reserve)
                .map((order) => (
                  <Row key={order.id} {...orderRow(order)} />
                ))}
              {orders && orders.length === (reserve ? 1 : 0) && (
                <p className="muted">{t('No orders yet.')}</p>
              )}
            </div>
          ],
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('Client ID'), <bdi key="email">{account.email}</bdi>],
                [t('IP limit'), account.ip_limit ? num(account.ip_limit) : t('Unlimited')],
                [t('Zone'), <bdi key="zone">{zone?.name}</bdi>],
                account.user_title && [
                  t('User title'),
                  <bdi key="title">{account.user_title}</bdi>
                ],
                [t('UUID'), <bdi key="uuid">{account.uuid}</bdi>],
                [
                  t('Subscription link'),
                  <bdi key="link" dir="ltr">
                    {account.subscription_url}
                  </bdi>
                ],
                [t('Started'), when(account.started_at)],
                [t('Ends'), when(account.expired_at)],
                renews && [t('Automatic renewal'), num(account.auto_renew_price)],
                [t('Created'), when(account.created_at)],
                [t('Changed'), when(account.modified_at)]
              ]}
            />
          ]
        ]}
      />
      {open === 'order' && <OrderForm customer={user} account={account} onClose={close} />}
      {open === 'edit' && <AccountForm account={account} onClose={close} />}
      {open === 'reset' && (
        <Confirm title={t('Reset traffic')} ok={t('Reset traffic')} run={reset} onClose={close}>
          {t('The used traffic of this account goes back to 0. The end date does not change.')}
        </Confirm>
      )}
      {open === 'renewal' && (
        <Confirm
          title={t('Turn off automatic renewal')}
          ok={t('Turn off automatic renewal')}
          run={stopRenewal}
          onClose={close}
        >
          {t('The customer gets a message. Only the customer can turn it on again.')}
        </Confirm>
      )}
      {open === 'delete' && (
        <Confirm
          title={t('Delete account {id}?', { id: numberOf(account.id) })}
          ok={t('Delete')}
          bad
          run={remove}
          onClose={close}
        >
          {t('The link of the customer stops working. This cannot be undone.')}
        </Confirm>
      )}
    </>
  );
};

const Account = () => {
  const { id } = useParams();
  const account = useGet(`accounts/${id}`);
  useTitle(t('Account {id}', { id: numberOf(id) }));
  return (
    <div className="ui">
      <Loaded state={account} missing={t('This account does not exist')} back="/accounts">
        {(data) => <Details key={data.id} account={data} />}
      </Loaded>
    </div>
  );
};

export default Account;
