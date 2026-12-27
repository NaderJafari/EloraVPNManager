import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useGet } from 'ui/data';
import { id as numberOf, num, when } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { List } from 'ui/List';
import { Loaded } from 'ui/Record';
import { useTitle } from 'ui/title';

const Figure = ({ label, value }) => (
  <div className="figure">
    <span>{label}</span>
    <b>{value}</b>
  </div>
);

const Figures = ({ results }) => (
  <div className="figures">
    <Figure label={t('Uses')} value={num(results.uses)} />
    <Figure label={t('Customers')} value={num(results.customers)} />
    <Figure label={t('First-time buyers')} value={num(results.first_time_buyers)} />
    <Figure label={t('List price total')} value={num(results.gross)} />
    <Figure label={t('Discount given')} value={num(results.code_discount)} />
    <Figure label={t('Amount received')} value={num(results.paid)} />
    {results.codes_sent !== null && (
      <>
        <Figure label={t('Codes sent')} value={num(results.codes_sent)} />
        <Figure
          label={t('Codes used')}
          value={t('{value}%', { value: results.codes_used_percent })}
        />
      </>
    )}
  </div>
);

const usesList = (id, title) => ({
  url: `discounts/${id}/uses`,
  name: 'uses',
  title,
  size: 20,
  noSearch: true,
  columns: [
    { head: m('Date'), cell: (use) => when(use.created_at) },
    {
      head: m('Customer'),
      cell: ({ user_id: user, customer }) =>
        user ? (
          <Link className="link" to={`/users/${user}`}>
            <bdi>{customer || numberOf(user)}</bdi>
          </Link>
        ) : (
          '—'
        )
    },
    {
      head: m('Order'),
      cell: ({ order_id: order }) =>
        order ? (
          <Link className="link" to={`/orders/${order}`}>
            {numberOf(order)}
          </Link>
        ) : (
          '—'
        )
    },
    { head: m('Service'), cell: ({ service }) => <bdi>{service || '—'}</bdi> },
    { head: m('Code'), cell: ({ code }) => ltr(code) },
    { head: m('Discount (Toman)'), num: true, cell: (use) => num(use.code_discount) },
    { head: m('Paid (Toman)'), num: true, cell: ({ paid }) => num(paid) }
  ]
});

const Results = () => {
  const { id } = useParams();
  const offer = useGet(`discounts/${id}`);
  const results = useGet(`discounts/${id}/results`);
  const name = offer.data?.name;
  const title = name && t('Results of {name}', { name });
  const list = useMemo(() => usesList(id, title), [id, title]);
  useTitle(t('Results'));
  return (
    <div className="ui">
      <Loaded state={offer} missing={t('This offer does not exist')} back="/discounts">
        {() => (
          <List
            list={list}
            head={<Loaded state={results}>{(data) => <Figures results={data} />}</Loaded>}
          />
        )}
      </Loaded>
    </div>
  );
};

export default Results;
