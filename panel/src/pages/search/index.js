import { useSearchParams } from 'react-router-dom';
import { accountRow } from 'pages/accounts/rows';
import { orderRow } from 'pages/orders/list';
import { paymentRow } from 'pages/payments/list';
import { contactOf } from 'ui/CustomerField';
import { useGet } from 'ui/data';
import { listed, num, userName } from 'ui/format';
import { t } from 'ui/i18n';
import { Amount, Button, Name, Row } from 'ui/kit';
import { Loaded } from 'ui/Record';
import { useTitle } from 'ui/title';
import { latinDigits } from 'utils/latinDigits';

const SHOWN = 6;

const Part = ({ heading, state, name, path, q, rowOf }) => (
  <section>
    <h2>{heading}</h2>
    <Loaded state={state}>
      {({ [name]: rows, total }) => (
        <>
          {rows.map((row) => (
            <Row key={row.id} {...rowOf(row)} />
          ))}
          {!rows.length && <p className="muted">{t('Nothing found.')}</p>}
          {total > rows.length && (
            <div className="actions">
              <Button to={`${path}?q=${encodeURIComponent(q)}`}>
                {t('Show all {total}', { total: num(total) })}
              </Button>
            </div>
          )}
        </>
      )}
    </Loaded>
  </section>
);

export const userRow = (user) => ({
  to: `/users/${user.id}`,
  title: <Name user={user} />,
  right: <Amount value={user.balance} />,
  sub: contactOf(user),
  subRight: t('Balance')
});

/** One search over customers, accounts, orders and payments. */
const Search = () => {
  const [params] = useSearchParams();
  const q = latinDigits(params.get('q') || '')
    .trim()
    .replace(/^[@#]/, '');
  const query = { q, limit: SHOWN };
  const users = useGet(q ? 'users' : null, query);
  const accounts = useGet(q ? 'accounts' : null, query);
  const orders = useGet(q ? 'orders' : null, query);
  // payments are found only by their number
  const payments = useGet(/^\d+$/.test(q) ? 'payments' : null, query);
  useTitle(t('Search'));

  if (!q)
    return (
      <div className="ui">
        <div className="top">
          <h1>{t('Search')}</h1>
        </div>
        <p>
          {t('Write a name, phone number, username or a number in the search box of the menu.')}
        </p>
      </div>
    );
  return (
    <div className="ui">
      <div className="top">
        <h1>{t('Results for {text}', { text: q })}</h1>
      </div>
      <div className="half">
        <div>
          <Part
            {...{ heading: t('Users'), state: users, name: 'users', path: '/users', q }}
            rowOf={userRow}
          />
          <Part
            {...{ heading: t('Accounts'), state: accounts, name: 'accounts', path: '/accounts', q }}
            rowOf={(account) => {
              const row = accountRow(account);
              const owner = account.full_name || (account.user && userName(account.user));
              return { ...row, sub: listed(owner, account.service_title) };
            }}
          />
        </div>
        <div>
          <Part
            {...{ heading: t('Orders'), state: orders, name: 'orders', path: '/orders', q }}
            rowOf={(order) => ({
              ...orderRow(order),
              sub: listed(order.user && userName(order.user), orderRow(order).sub)
            })}
          />
          {/^\d+$/.test(q) && (
            <Part
              {...{
                heading: t('Payments'),
                state: payments,
                name: 'payments',
                path: '/payments',
                q
              }}
              rowOf={(payment) => ({
                ...paymentRow(payment),
                sub: listed(payment.user && userName(payment.user), paymentRow(payment).sub)
              })}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default Search;
