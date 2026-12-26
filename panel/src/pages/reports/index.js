import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatPaymentAccountLabel } from 'pages/payments/add_edit/discountUtils';
import { id, num } from 'ui/format';
import { t } from 'ui/i18n';
import { Amount, Button, Note, Sums } from 'ui/kit';
import { today } from 'utils/tehranDays';
import Period from './Period';
import { downloadCsv } from './periodUtils';

const accountLabel = (row) =>
  row.payment_account_id
    ? `#${row.payment_account_id} ${formatPaymentAccountLabel(row)}`.trim()
    : t('No bank account');

/** The report as `[heading, lines]`, for the page and for the file. */
export const reportParts = (report) => [
  [
    t('In this period'),
    [
      ...report.received_by_account.map((row) => [
        t('Received: {account}', { account: accountLabel(row) }),
        row.amount
      ]),
      [t('Received'), report.received, true],
      [t('Sales'), report.sales],
      [t('Refunds of orders'), report.refunds],
      [t('Bonuses'), report.bonuses],
      [t('Adjustments'), report.adjustments],
      [t('Total change'), report.change, true]
    ]
  ],
  [t('Not part of the total'), [[t('Discounts given on orders'), report.discounts]]],
  [
    t('All balances together'),
    [
      [t('At the start'), report.opening],
      [t('Total change'), report.change],
      [t('At the end'), report.closing, true]
    ]
  ],
  [
    t('At the end of the period'),
    [
      [t('Customers have (credit)'), report.customer_credit],
      [t('Customers owe (debt)'), report.customer_debt],
      ...(report.without_customer
        ? [[t('Transactions of deleted customers'), report.without_customer]]
        : []),
      [t('Together'), report.closing, true]
    ]
  ]
];

const reportCsv = (report, { start_date: from, end_date: to }) => [
  [t('From'), from || ''],
  [t('To, included'), to || ''],
  ...reportParts(report).flatMap(([heading, lines]) => [
    [],
    [heading],
    ...lines.map(([label, value]) => [label, value])
  ])
];

const SHOWN_DIFFERENCES = 5;

const Differences = ({ rows }) => {
  const [all, setAll] = useState(false);
  return (
    <Note red>
      {t(
        'Today, the balance of these customers does not match their transactions. The report uses the transactions.'
      )}
      {(all ? rows : rows.slice(0, SHOWN_DIFFERENCES)).map((row) => (
        <p key={row.user_id}>
          <Link className="link" to={`/users/${row.user_id}/statement`}>
            {t('Customer {id}', { id: id(row.user_id) })}
          </Link>
          :{' '}
          {t('balance {balance}, transactions {total}', {
            balance: num(row.balance),
            total: num(row.transactions)
          })}
        </p>
      ))}
      {rows.length > SHOWN_DIFFERENCES && (
        <Button onClick={() => setAll(!all)}>
          {all ? t('Show fewer') : t('Show all {total}', { total: rows.length })}
        </Button>
      )}
    </Note>
  );
};

const Part = ({ part: [heading, lines] }) => (
  <section>
    <h2>{heading}</h2>
    <Sums rows={lines.map(([label, value, total]) => [label, <Amount value={value} />, total])} />
  </section>
);

const MoneyReport = () => {
  const [initial] = useState(() => ({
    start_date: today().subtract(29, 'day').format('YYYY-MM-DD'),
    end_date: today().format('YYYY-MM-DD')
  }));

  return (
    <div className="ui">
      <div className="top">
        <h1>{t('Money Report')}</h1>
      </div>
      <p className="muted">
        {t(
          'Amounts are in Toman and show how customer balances changed: a payment adds, a sale takes away. Each one counts on the day it was booked, in Tehran time.'
        )}
      </p>
      <Period
        url="reports/money"
        initial={initial}
        actions={(report, period) => (
          <Button onClick={() => downloadCsv('money-report.csv', reportCsv(report, period))}>
            {t('Export CSV')}
          </Button>
        )}
      >
        {(report) => {
          const [change, outside, together, end] = reportParts(report);
          return (
            <>
              {report.balance_differences.length > 0 && (
                <Differences rows={report.balance_differences} />
              )}
              <div className="half">
                <div>
                  <Part part={change} />
                  <Part part={outside} />
                </div>
                <div>
                  <Part part={together} />
                  <Part part={end} />
                </div>
              </div>
            </>
          );
        }}
      </Period>
    </div>
  );
};

export default MoneyReport;
