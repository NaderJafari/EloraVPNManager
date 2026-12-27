import { useEffect, useMemo, useRef, useState } from 'react';
import { Formik } from 'formik';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import { TRAFFIC } from 'pages/accounts/Usage';
import Chart from 'ui/Chart';
import { refreshAll, useGet } from 'ui/data';
import { DateField } from 'ui/fields';
import { clockOf, day, num } from 'ui/format';
import { digits, m, t } from 'ui/i18n';
import { Button, Failed, Loading, Segments } from 'ui/kit';
import { useZones } from 'ui/pickers';
import { convertByteToInt } from 'utils';
import { showClock } from 'utils/moments';
import { buildRange } from './range';

const REFRESH_MS = 600000;
const CUSTOM = 4;
const RANGES = [
  { id: 24, name: m('24 hours') },
  { id: 1, name: m('Today') },
  { id: 7, name: m('1 week') },
  { id: 30, name: m('1 month') },
  { id: CUSTOM, name: m('Custom') }
];
const PEOPLE = '#1b1b1a';

const size = (value) => t('{size} GB', { size: num(value, 2) });

/** A figure that did not load is never shown as 0, nor as an old number. */
const Figure = ({ name, state, to, children, sub }) => {
  const content = (
    <>
      <span>{name}</span>
      <b>{state.failed ? '—' : children ?? '…'}</b>
      <span className={state.failed ? 'bad small' : 'muted small'}>
        {state.failed ? t('Not loaded') : sub}
      </span>
    </>
  );
  return to ? (
    <Link className="figure" to={to}>
      {content}
    </Link>
  ) : (
    <div className="figure">{content}</div>
  );
};

/** The report with sizes in GB, the oldest first, as the chart reads. */
export const trafficOf = (report) => {
  const rows = [...report].reverse().map(({ date, download, upload, count }) => ({
    date,
    download: convertByteToInt(download || 0),
    upload: convertByteToInt(upload || 0),
    count: count || 0
  }));
  const sum = (name) => rows.reduce((all, row) => all + row[name], 0);
  return {
    rows,
    download: sum('download'),
    upload: sum('upload'),
    people: rows.length ? Math.round(sum('count') / rows.length) : 0
  };
};

const Traffic = ({ traffic, hourly }) => {
  const [table, setTable] = useState(false);
  // the server counts whole days of Tehran, so the hours are of Tehran too
  const at = ({ date }) =>
    hourly ? digits(showClock(date, 'Asia/Tehran')) : day(date.slice(0, 10));
  if (!traffic.rows.length) return <p>{t('No traffic in this period.')}</p>;
  return (
    <>
      <p className="counts">
        <span>
          {t('Download')} <b>{size(traffic.download)}</b>
        </span>
        <span>
          {t('Upload')} <b>{size(traffic.upload)}</b>
        </span>
        <Button onClick={() => setTable(!table)}>
          {table ? t('Show chart') : t('Show table')}
        </Button>
      </p>
      {table ? (
        <div className="scroll">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{t('Time')}</th>
                {[t('Download, GB'), t('Upload, GB'), t('Active users')].map((head) => (
                  <th key={head} scope="col" className="num">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...traffic.rows].reverse().map((row) => (
                <tr key={row.date}>
                  <td>{at(row)}</td>
                  <td className="num" data-label={t('Download, GB')}>
                    {num(row.download, 2)}
                  </td>
                  <td className="num" data-label={t('Upload, GB')}>
                    {num(row.upload, 2)}
                  </td>
                  <td className="num" data-label={t('Active users')}>
                    {num(row.count)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <Chart
            label={t('Traffic, GB')}
            series={TRAFFIC.map((series) => ({ ...series, name: t(series.name) }))}
            rows={traffic.rows.map((row) => ({
              label: at(row),
              title: `${at(row)}, ${t('Download')} ${size(row.download)}, ${t('Upload')} ${size(row.upload)}`,
              values: [row.download, row.upload]
            }))}
          />
          <h2>{t('Active users')}</h2>
          <Chart
            line
            label={t('Active users')}
            series={[{ name: t('Active users'), color: PEOPLE }]}
            rows={traffic.rows.map((row) => ({
              label: at(row),
              title: `${at(row)}, ${num(row.count)}`,
              values: [row.count]
            }))}
          />
        </>
      )}
    </>
  );
};

// what the server answers when it does not run from a release
const UNKNOWN = m('Unknown');
const known = (value) => (value === UNKNOWN ? t(UNKNOWN) : String(value));

const Version = () => {
  const { data } = useGet('version');
  if (!data) return null;
  const built = dayjs(data.build_date);
  return (
    <p className="muted small">
      {t('Version {version}, built {date}', {
        version: known(data.version),
        date: built.isValid() ? day(built.format('YYYY-MM-DD')) : known(data.build_date)
      })}
    </p>
  );
};

const every = { every: REFRESH_MS };

const Dashboard = () => {
  const accounts = useGet('accounts/report', undefined, every);
  const payments = useGet('payments', { status: 'PENDING', limit: 1 }, every);
  const orders = useGet('orders', { status: 'OPEN', limit: 1 }, every);
  const zones = useZones();

  const [date, setDate] = useState(24);
  const [zone, setZone] = useState(0);
  const [days, setDays] = useState({ start_date: null, end_date: null });
  // the range ends now, so each refresh asks for a new one
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTurn((old) => old + 1), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);
  const range = useMemo(() => buildRange({ date, ...days }), [date, days, turn]);
  const report = useGet(range && 'accounts/report_used_traffic', {
    ...range,
    account_id: 0,
    host_zone_id: zone
  });

  // while the same range is read again its last answer stays
  const choice = JSON.stringify([date, zone, days]);
  const last = useRef({});
  if (report.data && last.current.data !== report.data)
    last.current = { choice, data: report.data, at: dayjs() };
  const known = last.current.choice === choice && !report.failed ? last.current.data : null;
  const traffic = useMemo(() => known && trafficOf(known), [known]);

  const active = accounts.data?.active ?? 0;
  const total = accounts.data?.total ?? 0;
  const pending = payments.data?.total;
  const hourly = range?.trunc === 'hour';
  const failed = [accounts, payments, orders].filter((state) => state.failed);

  return (
    <div className="ui">
      <div className="top">
        <h1>{t('Dashboard')}</h1>
        <div className="actions">
          {last.current.at && (
            <span className="muted">
              {t('Updated {time}', { time: clockOf(last.current.at.toISOString()) })}
            </span>
          )}
          <Button
            busy={report.loading && Boolean(known)}
            onClick={() => {
              refreshAll();
              setTurn(turn + 1);
            }}
          >
            {t('Refresh')}
          </Button>
        </div>
      </div>
      <div className="figures">
        <Figure
          name={t('Active accounts')}
          state={accounts}
          to="/accounts"
          sub={
            accounts.data &&
            t('of {total}, {off} off. Test accounts are left out', {
              total: num(total),
              off: num(total - active)
            })
          }
        >
          {accounts.data && num(active)}
        </Figure>
        <Figure
          name={t('Pending payments')}
          state={payments}
          to="/payments?status=PENDING"
          sub={t('Waiting for your decision')}
        >
          {payments.data && (
            <>
              {num(pending)} {pending > 0 && <i className="dot" />}
            </>
          )}
        </Figure>
        <Figure
          name={t('Open orders')}
          state={orders}
          to="/orders?status=OPEN"
          sub={t('Not yet paid')}
        >
          {orders.data && num(orders.data.total)}
        </Figure>
        <Figure
          name={t('Traffic')}
          state={report}
          sub={
            traffic &&
            (hourly
              ? t('{n} active users an hour, on average', { n: traffic.people })
              : t('{n} active users a day, on average', { n: traffic.people }))
          }
        >
          {traffic && size(traffic.download + traffic.upload)}
        </Figure>
      </div>
      {failed.length > 0 && (
        <p className="error" role="alert">
          {t('Some figures could not be loaded. They are unknown, not zero.')}{' '}
          <Button onClick={() => failed.forEach(({ reload }) => reload())}>{t('Retry')}</Button>
        </p>
      )}
      <h2>{t('Traffic, Tehran time')}</h2>
      <div className="tools">
        <Segments
          label={t('Period')}
          options={RANGES.map(({ id, name }) => ({ id, name: t(name) }))}
          value={date}
          onChange={setDate}
        />
        <label className="field">
          {t('Zone')}
          <select value={zone} onChange={(event) => setZone(Number(event.target.value))}>
            <option value={0}>{t('All zones')}</option>
            {zones.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {date === CUSTOM && (
        <Formik initialValues={days} onSubmit={setDays}>
          {({ submitForm }) => (
            <div className="tools">
              <DateField day name="start_date" label={t('First day')} />
              <DateField day name="end_date" label={t('Last day|range')} />
              <Button onClick={submitForm}>{t('Show')}</Button>
            </div>
          )}
        </Formik>
      )}
      {!range && <p className="muted">{t('Choose the first and the last day.')}</p>}
      {range && report.failed && <Failed onRetry={report.reload} />}
      {range && !report.failed && !traffic && <Loading />}
      {range && traffic && <Traffic traffic={traffic} hourly={hourly} />}
      <Version />
    </div>
  );
};

export default Dashboard;
