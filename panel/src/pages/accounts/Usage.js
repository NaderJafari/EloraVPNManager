import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useParams } from 'react-router-dom';
import { buildRange } from 'pages/dashboard/range';
import Chart from 'ui/Chart';
import { useGet } from 'ui/data';
import { clockOf, day, id as numberOf, num, when } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Button, Facts, Name, notifyError, Segments } from 'ui/kit';
import { Loaded } from 'ui/Record';
import { useTitle } from 'ui/title';
import { convertByteToInt, exportAsImage, getDevice, parseServerTime } from 'utils';

const PERIODS = [
  { id: 24, name: m('24 hours') },
  { id: 1, name: m('Today') },
  { id: 7, name: m('1 week') },
  { id: 30, name: m('1 month') },
  { id: -1, name: m('All time') }
];
export const TRAFFIC = [
  { name: m('Download'), color: '#2a78d6' },
  { name: m('Upload'), color: '#eb6834' }
];

/** The report in GB, the oldest first, with its sums. The average counts only times with traffic. */
export const usageOf = (report) => {
  const rows = [...report].reverse().map(({ date, download, upload }) => ({
    date,
    download: convertByteToInt(download || 0),
    upload: convertByteToInt(upload || 0)
  }));
  const sum = (name) => rows.reduce((all, row) => all + row[name], 0);
  const download = sum('download');
  return {
    rows,
    download,
    upload: sum('upload'),
    average: rows.length ? download / rows.length : 0
  };
};

// The table goes to the customer: Persian in every language of the panel, at Tehran time.
const persian = (value, digits = 2) =>
  new Intl.NumberFormat('fa-IR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value);
const persianDay = (date, options = { timeZone: 'Asia/Tehran' }) =>
  new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', ...options }).format(
    parseServerTime(date).toDate()
  );
const persianTime = (date, hourly) =>
  hourly
    ? persianDay(date, { timeStyle: 'short', timeZone: 'Asia/Tehran' })
    : persianDay(date, { timeZone: 'UTC' }); // a whole day of Tehran, sent without a zone

const CustomerTable = ({ account, user, usage, hourly }) => (
  <div className="for-customer" dir="rtl" lang="fa">
    <p>
      <strong>
        <Name user={user} />
      </strong>
      <br />
      سرویس: <bdi>{account.email}</bdi>
      <br />
      پایان: {account.expired_at ? persianDay(account.expired_at) : 'بدون محدودیت زمان'}
    </p>
    <table>
      <thead>
        <tr>
          <th scope="col">تاریخ</th>
          <th scope="col">دانلود</th>
          <th scope="col">آپلود</th>
          <th scope="col">مجموع</th>
        </tr>
      </thead>
      <tbody>
        {[...usage.rows].reverse().map((row) => (
          <tr key={row.date} className={row.download > usage.average ? 'much' : 'little'}>
            <td>{persianTime(row.date, hourly)}</td>
            <td>{persian(row.download)}</td>
            <td>{persian(row.upload)}</td>
            <td>{persian(row.download + row.upload)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">مجموع، گیگابایت</th>
          <td>{persian(usage.download)}</td>
          <td>{persian(usage.upload)}</td>
          <td>{persian(usage.download + usage.upload)}</td>
        </tr>
      </tfoot>
    </table>
  </div>
);

const Report = ({ account }) => {
  const [period, setPeriod] = useState({ id: 1, range: buildRange({ date: 1 }) });
  const [table, setTable] = useState(false);
  const [saving, setSaving] = useState(false);
  const picture = useRef();
  const user = useGet(`users/${account.user_id}`).data;
  const report = useGet('accounts/report_used_traffic', {
    account_id: account.id,
    ...period.range
  });
  const hourly = period.range.trunc === 'hour';
  const size = (value, decimals = 1) => t('{size} GB', { size: num(value, decimals) });

  const saveImage = () => {
    const before = table;
    // the picture is always the table, so it has to stand on the page
    flushSync(() => {
      setSaving(true);
      setTable(true);
    });
    return exportAsImage(picture.current, `usage-${account.id}`)
      .catch(notifyError)
      .finally(() => {
        setSaving(false);
        setTable(before);
      });
  };

  return (
    <Loaded state={report}>
      {(data) => {
        const usage = usageOf(data);
        return (
          <>
            <Segments
              label={t('Period')}
              options={PERIODS.map(({ id, name }) => ({ id, name: t(name) }))}
              value={period.id}
              onChange={(id) => setPeriod({ id, range: buildRange({ date: id }) })}
            />
            <div className="actions">
              <Button onClick={() => setTable(!table)}>
                {table ? t('Show chart') : t('Show table')}
              </Button>
              <Button busy={saving} disabled={!usage.rows.length || !user} onClick={saveImage}>
                {getDevice() ? t('Share image') : t('Download image')}
              </Button>
            </div>
            <div className="narrow">
              <Facts
                rows={[
                  [t('Total'), size(usage.download + usage.upload)],
                  [t('Download'), size(usage.download)],
                  [t('Upload'), size(usage.upload)],
                  [
                    t('Average download'),
                    hourly
                      ? t('{size} GB per hour', { size: num(usage.average, 2) })
                      : t('{size} GB per day', { size: num(usage.average, 2) })
                  ]
                ]}
              />
            </div>
            {!usage.rows.length && <p>{t('No traffic in this period.')}</p>}
            {usage.rows.length > 0 && !table && (
              <Chart
                label={t('Traffic of this account, GB')}
                series={TRAFFIC.map((series) => ({ ...series, name: t(series.name) }))}
                rows={usage.rows.map((row) => {
                  const at = hourly ? when(row.date) : day(row.date.slice(0, 10));
                  return {
                    label: hourly ? clockOf(row.date) : at,
                    title: `${at}, ${t('Download')} ${size(row.download, 2)}, ${t('Upload')} ${size(row.upload, 2)}`,
                    values: [row.download, row.upload]
                  };
                })}
              />
            )}
            {usage.rows.length > 0 && table && user && (
              <>
                <div className="scroll">
                  <div ref={picture}>
                    <CustomerTable {...{ account, user, usage, hourly }} />
                  </div>
                </div>
                <p className="muted">
                  {t('This table is in Persian because it goes to the customer.')}
                </p>
              </>
            )}
          </>
        );
      }}
    </Loaded>
  );
};

const Usage = () => {
  const { id } = useParams();
  const account = useGet(`accounts/${id}`);
  useTitle(t('Usage'));
  return (
    <div className="ui">
      <div className="top">
        <h1>{t('Usage of account {id}', { id: numberOf(id) })}</h1>
      </div>
      <Loaded state={account} missing={t('This account does not exist')} back="/accounts">
        {(data) => <Report key={data.id} account={data} />}
      </Loaded>
    </div>
  );
};

export default Usage;
