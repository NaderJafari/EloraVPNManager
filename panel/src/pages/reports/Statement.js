import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { typeName } from 'pages/transactions/list';
import { id as numberOf, num, when } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Amount, Button, Facts, Note } from 'ui/kit';
import { useTitle } from 'ui/title';
import { showMoment } from 'utils/moments';
import Period from './Period';
import { downloadCsv } from './periodUtils';

const PAGE = 50;
const ALL_TIME = { start_date: null, end_date: null };
const HEADERS = [m('Date'), m('Type'), m('Reason'), m('Plus'), m('Minus'), m('Balance'), m('By')];
const NUMBERS = ['Plus', 'Minus', 'Balance'];

// Excel sorts Gregorian dates, whatever calendar the admin reads.
const fileTime = (row) =>
  row.created_at ? showMoment(row.created_at, { calendar: 'gregorian' }) : '';

export const statementCsv = ({ opening, rows, closing }) => [
  HEADERS.map((head) => t(head)),
  ['', '', t('Opening balance'), '', '', opening, ''],
  ...rows.map((row) => [
    fileTime(row),
    typeName(row.type),
    row.reason,
    row.amount > 0 ? row.amount : '',
    row.amount < 0 ? -row.amount : '',
    row.balance,
    row.created_by
  ]),
  ['', '', t('Closing balance'), '', '', closing, '']
];

const Rows = ({ rows }) => {
  const [page, setPage] = useState(0);
  const shown = rows.slice(page * PAGE, (page + 1) * PAGE);
  const cell = (head) => ({
    'data-label': head === 'Date' ? undefined : t(head),
    className: NUMBERS.includes(head) ? 'num' : undefined
  });
  if (!rows.length) return <p className="muted">{t('No money has moved in this period.')}</p>;
  return (
    <>
      <div className="scroll">
        <table className="table">
          <thead>
            <tr>
              {HEADERS.map((head) => (
                <th key={head} scope="col" className={NUMBERS.includes(head) ? 'num' : undefined}>
                  {t(head)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.id}>
                <td>
                  <Link className="link" to={`/transactions/${row.id}`}>
                    {when(row.created_at)}
                  </Link>
                </td>
                <td {...cell('Type')}>{typeName(row.type)}</td>
                <td {...cell('Reason')}>
                  <bdi>{row.reason}</bdi>
                </td>
                <td {...cell('Plus')}>{row.amount > 0 ? num(row.amount) : ''}</td>
                <td {...cell('Minus')}>{row.amount < 0 ? num(-row.amount) : ''}</td>
                <td {...cell('Balance')}>
                  <Amount value={row.balance} />
                </td>
                <td {...cell('By')}>{row.created_by || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <span className="muted">
          {t('{from} to {to} of {total}', {
            from: num(page * PAGE + 1),
            to: num(page * PAGE + shown.length),
            total: num(rows.length)
          })}
        </span>
        <div className="actions always">
          <Button disabled={!page} onClick={() => setPage(page - 1)}>
            {t('Previous')}
          </Button>
          <Button disabled={(page + 1) * PAGE >= rows.length} onClick={() => setPage(page + 1)}>
            {t('Next')}
          </Button>
        </div>
      </div>
    </>
  );
};

const Statement = () => {
  const { id } = useParams();
  useTitle(t('Statement'));

  return (
    <div className="ui">
      <div className="top">
        <h1>{t('Statement')}</h1>
      </div>
      {/* the key starts over for another customer */}
      <Period
        key={id}
        url={`users/${id}/statement`}
        initial={ALL_TIME}
        actions={(statement) => (
          <Button
            onClick={() =>
              downloadCsv(`statement-${statement.user_id}.csv`, statementCsv(statement))
            }
          >
            {t('Export CSV')}
          </Button>
        )}
      >
        {(statement) => (
          <>
            <p>
              <Link className="link" to={`/users/${statement.user_id}`}>
                <bdi>{statement.name}</bdi> {numberOf(statement.user_id)}
              </Link>
            </p>
            {statement.difference !== 0 && (
              <Note red>
                {t(
                  'The balance of this customer today is {balance}, but all transactions together make {total}. The difference of {difference} has no transaction.',
                  {
                    balance: num(statement.balance),
                    total: num(statement.balance - statement.difference),
                    difference: num(statement.difference)
                  }
                )}
              </Note>
            )}
            <div className="narrow">
              <Facts
                rows={[
                  [t('Opening balance'), <Amount key="opening" value={statement.opening} />],
                  [t('Closing balance'), <Amount key="closing" value={statement.closing} />]
                ]}
              />
            </div>
            <Rows key={statement.rows[0]?.id} rows={statement.rows} />
            <p className="muted small">
              {t(
                'Amounts are in Toman. A dash under By means the customer, the system, or an admin from before names were stored.'
              )}
            </p>
          </>
        )}
      </Period>
    </div>
  );
};

export default Statement;
