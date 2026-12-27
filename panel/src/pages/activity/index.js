import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getActivity } from 'services/activityService';
import { useGet } from 'ui/data';
import { SelectField } from 'ui/fields';
import { when } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { Button, Chip, Failed, Loading, Note } from 'ui/kit';
import { ListTools, Table } from 'ui/List';
import { actorText, RESULTS, toQuery, usesDefaultPeriod } from './activityFormat';
import Details from './Details';

const useActions = () => useGet('activity/actions').data || [];

const EventInput = (props) => {
  const [params] = useSearchParams();
  const kind = params.get('kind') || 'event';
  const actions = useActions().filter((action) => kind === 'all' || action.kind === kind);
  return (
    <SelectField
      {...props}
      empty={t('Any')}
      options={actions.map(({ action, label }) => ({ id: action, name: t(label) }))}
    />
  );
};
const EventName = ({ value }) =>
  t(useActions().find(({ action }) => action === value)?.label) || value;

const FILTERS = [
  { name: 'action', label: m('Event'), Input: EventInput, Shown: EventName },
  { name: 'user_id', label: m('Customer'), type: 'customer' },
  {
    name: 'actor_type',
    label: m('Done by'),
    type: 'select',
    options: [
      { id: 'customer', name: m('Customer') },
      { id: 'admin', name: m('Admin') },
      { id: 'system', name: m('System') }
    ]
  },
  {
    name: 'result',
    label: m('Result'),
    type: 'select',
    options: Object.entries(RESULTS).map(([id, [name]]) => ({ id, name }))
  },
  { name: 'order_id', label: m('Order number'), type: 'number' },
  { name: 'payment_id', label: m('Payment number'), type: 'number' },
  { name: 'account_id', label: m('Account number|service'), type: 'number' },
  { name: 'start_date', label: m('First day'), type: 'from' },
  { name: 'end_date', label: m('Last day|range'), type: 'to' }
];

const LOG = {
  tabs: {
    param: 'kind',
    first: true,
    // an event belongs to one kind
    clears: { action: null },
    options: [
      { id: '', name: m('Business events') },
      { id: 'bot', name: m('Bot activity') },
      { id: 'all', name: m('All') }
    ]
  },
  filters: FILTERS
};

const customerOf = (row) => row.user_name || (row.telegram_id ? ltr(`#${row.telegram_id}`) : '—');

const columnsOf = (labelOf) => [
  { head: m('Event'), cell: labelOf },
  { head: m('When'), cell: (row) => when(row.created_at) },
  { head: m('Customer'), cell: (row) => <bdi>{customerOf(row)}</bdi> },
  {
    head: m('Details'),
    cell: (row) => (
      <>
        <bdi>{row.summary}</bdi>{' '}
        {row.result !== 'ok' && RESULTS[row.result] && (
          <Chip tone={RESULTS[row.result][1]}>{t(RESULTS[row.result][0])}</Chip>
        )}
      </>
    )
  },
  { head: m('Done by'), cell: (row) => <bdi>{actorText(row)}</bdi> }
];

const filtersOf = (params) => {
  const kind = params.get('kind') || 'event';
  return {
    kind: kind === 'all' ? null : kind,
    q: (params.get('q') || '').slice(0, 200), // the server refuses a longer one
    ...Object.fromEntries(FILTERS.map(({ name }) => [name, params.get(name)]))
  };
};

/** The rows of a search, 50 at a time. A late answer of an older search is left out. */
const useLog = (filters) => {
  const key = JSON.stringify(filters);
  const request = useRef(0);
  // query: what the rows answer, so that older ones belong to the same search
  const [log, setLog] = useState({ rows: [], state: 'loading' });

  const load = useCallback((query, cursor) => {
    const mine = ++request.current;
    setLog((old) => ({ ...old, state: 'loading' }));
    getActivity(cursor ? { ...query, cursor } : query)
      .then(({ items, next }) => {
        if (mine !== request.current) return;
        setLog((old) => ({
          rows: cursor ? [...old.rows, ...items] : items,
          next,
          query,
          state: 'ready'
        }));
      })
      .catch(() => mine === request.current && setLog((old) => ({ ...old, state: 'failed' })));
  }, []);

  const start = useCallback(() => {
    setLog({ rows: [], state: 'loading' });
    load(toQuery(JSON.parse(key)));
  }, [key, load]);

  useEffect(() => {
    start();
    return () => {
      request.current += 1;
    };
  }, [start]);

  return { ...log, start, older: () => load(log.query, log.next) };
};

const Activity = () => {
  const [params] = useSearchParams();
  const filters = filtersOf(params);
  const { rows, next, state, start, older } = useLog(filters);
  const [shown, setShown] = useState(null);
  const actions = useActions();
  // without the names the log still works: the codes are shown
  const labelOf = (row) =>
    t(actions.find(({ action }) => action === row.action)?.label) || row.action;

  return (
    <div className="ui">
      <div className="top">
        <h1>{t('Activity Log')}</h1>
      </div>
      <ListTools list={LOG} busy={state === 'loading' && rows.length > 0} onRefresh={start} />
      {usesDefaultPeriod(filters) && (
        <p className="muted">
          {t('The last 30 days. For older entries, choose days or a number in the filters.')}
        </p>
      )}
      {rows.length > 0 && (
        <Table list={{ columns: columnsOf(labelOf) }} rows={rows} onOpen={setShown} />
      )}
      {state === 'loading' && !rows.length && <Loading />}
      {state === 'ready' && !rows.length && (
        <div className="state">
          <h2>{t('No activity found')}</h2>
        </div>
      )}
      {state === 'failed' &&
        (rows.length ? (
          <Note red>
            {t('Older entries could not be loaded.')} <Button onClick={older}>{t('Retry')}</Button>
          </Note>
        ) : (
          <Failed onRetry={start} />
        ))}
      {next && state !== 'failed' && (
        <div className="actions">
          <Button busy={state === 'loading'} onClick={older}>
            {t('Load older')}
          </Button>
        </div>
      )}
      {shown && (
        <Details key={shown.id} row={shown} label={labelOf(shown)} onClose={() => setShown(null)} />
      )}
    </div>
  );
};

export default Activity;
