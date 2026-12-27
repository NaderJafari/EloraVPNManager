import { Link, useNavigate } from 'react-router-dom';
import { finalPrice } from 'pages/orders/list';
import { amountOf } from 'pages/payments/list';
import { useGet } from 'ui/data';
import { id, num, waited } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Button, Name, Note, Two } from 'ui/kit';
import { Loaded } from 'ui/Record';
import useWork from './useWork';

const KINDS = {
  payment: m('Top-up to check'),
  unpaid: m('Unpaid order'),
  stuck: m('Paid, not delivered')
};

export const Figure = ({ to, label, value, sub }) => (
  <Link className="figure" to={to}>
    <span>{label}</span>
    <b>{value}</b>
    <span className="muted small">{sub}</span>
  </Link>
);

const Waiting = () => {
  const navigate = useNavigate();
  const work = useWork(30000);
  const accounts = useGet('accounts/report').data;
  return (
    <div className="ui">
      <div className="top">
        <h1>{t('Waiting')}</h1>
        <div className="actions">
          <Button onClick={work.reload}>{t('Refresh')}</Button>
        </div>
      </div>
      <Loaded state={work}>
        {({ items, isCut, payments, unpaid }) => (
          <>
            <div className="figures">
              <Figure
                to="/payments?status=PENDING"
                label={t('Pending payments')}
                value={num(payments)}
                sub={t('Top-ups to check')}
              />
              <Figure
                to="/orders?status=OPEN"
                label={t('Unpaid orders')}
                value={num(unpaid)}
                sub={t('Open and pending')}
              />
              {accounts && (
                <Figure
                  to="/accounts?enable=true"
                  label={t('Active accounts')}
                  value={num(accounts.active)}
                  sub={t('of {total}', { total: num(accounts.total) })}
                />
              )}
            </div>
            {isCut && <Note>{t('Only the 100 oldest of each kind are listed here.')}</Note>}
            {items.length ? (
              <div className="scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">{t('Customer')}</th>
                      <th scope="col">{t('What')}</th>
                      <th scope="col" className="num">
                        {t('Amount, Toman')}
                      </th>
                      <th scope="col" className="num">
                        {t('Waiting|time')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(({ kind, user, at, payment, order }) => {
                      const record = payment || order;
                      const to = `/${payment ? 'payments' : 'orders'}/${record.id}`;
                      return (
                        <tr
                          key={to}
                          className="opens"
                          onClick={(event) => {
                            if (!event.target.closest('a')) navigate(to);
                          }}
                        >
                          <td>
                            <Link className="link" to={to}>
                              {user ? <Name user={user} /> : t('Deleted customer')}
                            </Link>
                          </td>
                          <td data-label={t('What')}>
                            <Two sub={id(record.id)}>{t(KINDS[kind])}</Two>
                          </td>
                          <td className="num" data-label={t('Amount, Toman')}>
                            {num(payment ? amountOf(payment) : finalPrice(order))}
                          </td>
                          <td className="num" data-label={t('Waiting|time')}>
                            {waited(at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>{t('Nothing waits. New top-ups and unpaid orders appear here.')}</p>
            )}
          </>
        )}
      </Loaded>
    </div>
  );
};

export default Waiting;
