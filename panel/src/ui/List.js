import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { latinDigits } from 'utils/latinDigits';
import { preferences } from 'utils/preferences';
import { endOfDay, startOfDay } from 'utils/tehranDays';
import { CustomerField } from './CustomerField';
import { useGet } from './data';
import { DateField, NumberField, SelectField, TextField } from './fields';
import { day, num } from './format';
import { digits, ltr, m, t } from './i18n';
import { Button, Failed, Loading, Note, Row, Segments } from './kit';
import { FormPanel } from './Panel';

/*
 * A list is described by one object:
 * - path, url, name: its page, its address on the server and the name of the rows in the answer
 * - title: English text; columns: `{ head, cell(row), num }`; open(row): the page of a row
 * - side(row): `[title, right, sub]` for the list beside an open record
 * - heading: 'h2' when the list is a part of a page that has its own title
 * - tabs: `{ param, options }`, with `first` when the first of them is not “All”, and `clears`:
 *   filters that do not fit another tab; sorts: `{ id, name }`; sort: the first order
 * - size: rows of a page, when it is not the choice of the profile
 * - pick(row, params): leaves rows out here, for a filter the server does not have; it needs a
 *   `size` that holds the whole list
 * - filters: `{ name, label, type, options, empty }`, type: select, customer, from, to, number, text;
 *   or `{ name, label, Input, Shown }` with its own field and its own text for a chosen value
 * Tab, filters, search, sort and page live in the address, so a link or a reload brings them back.
 */

const SENT_AS = { from: startOfDay, to: endOfDay };

// links from before the redesign
const read = (params, name) =>
  params.get(name) ?? (name === 'user_id' ? params.get('userId') : null);

/** What the server is asked for, from the address of a list. */
export const queryOf = (list, params, size, isPhone) => {
  const page = Math.max(1, Number(params.get('page')) || 1);
  const query = {
    // shortcut: a phone reads the whole list again for each next part, fine for a few hundred rows
    offset: isPhone ? 0 : (page - 1) * size,
    limit: isPhone ? page * size : size,
    sort: params.get('sort') || list.sort,
    q: params.get('q') || undefined,
    ...list.fixed
  };
  if (list.tabs) query[list.tabs.param] = read(params, list.tabs.param) || list.tabs.all;
  (list.filters || []).forEach(({ name, type }) => {
    const value = read(params, name);
    if (value) query[name] = SENT_AS[type] ? SENT_AS[type](value) : value;
  });
  return query;
};

const PHONE = '(max-width: 820px)';
export const useIsPhone = () => {
  const [is, setIs] = useState(() => Boolean(window.matchMedia?.(PHONE).matches));
  useEffect(() => {
    const media = window.matchMedia?.(PHONE);
    const change = () => setIs(media.matches);
    media?.addEventListener?.('change', change);
    return () => media?.removeEventListener?.('change', change);
  }, []);
  return is;
};

const FilterInput = ({ filter }) => {
  const { name, type, options = [], empty = m('Any'), hint } = filter;
  const shared = { name, label: t(filter.label), hint: hint && t(hint) };
  if (filter.Input) return <filter.Input {...shared} />;
  if (type === 'customer') return <CustomerField {...shared} />;
  if (type === 'from' || type === 'to')
    return <DateField {...shared} day hint={t('Days of Tehran, this day included')} />;
  if (type === 'number') return <NumberField {...shared} signed={filter.signed} />;
  if (type === 'select')
    return (
      <SelectField
        {...shared}
        empty={t(empty)}
        options={options.map((option) => ({ id: option.id, name: t(option.name) }))}
      />
    );
  return <TextField {...shared} />;
};

const shownValue = ({ type, options = [], Shown }, value) => {
  if (Shown) return <Shown value={value} />;
  if (type === 'customer') return ltr(`#${digits(value)}`);
  if (type === 'from' || type === 'to') return day(value);
  if (type === 'number') return num(value);
  if (type === 'select') {
    const option = options.find(({ id }) => String(id) === value);
    return option ? t(option.name) : value;
  }
  return value;
};

const Search = ({ value, onSearch }) => {
  const [text, setText] = useState(value);
  const sent = useRef(value);
  const send = useRef(onSearch);
  send.current = onSearch;

  useEffect(() => {
    if (value !== sent.current) setText(value);
    sent.current = value;
  }, [value]);

  useEffect(() => {
    const next = latinDigits(text).trim();
    if (next === sent.current) return undefined;
    const timer = setTimeout(() => {
      sent.current = next;
      send.current(next);
    }, 500);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <label className="field">
      {t('Search')}
      <input
        type="search"
        dir="auto"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </label>
  );
};

/** With `onOpen` a row opens something on this page, instead of the page of `list.open`. */
export const Table = ({ list, rows, stale, onOpen }) => {
  const navigate = useNavigate();
  return (
    <div className={stale ? 'scroll stale' : 'scroll'}>
      <table className="table">
        <thead>
          <tr>
            {list.columns.map(({ head, num: isNumber }) => (
              <th key={head} className={isNumber ? 'num' : undefined} scope="col">
                {t(head)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const to = list.open?.(row);
            return (
              <tr
                key={row.id}
                className={to || onOpen ? 'opens' : undefined}
                onClick={(event) => {
                  // a link or a button in the row does its own work, and text can be selected
                  if (event.target.closest('a, button') || String(window.getSelection())) return;
                  if (onOpen) onOpen(row);
                  else if (to) navigate(to);
                }}
              >
                {list.columns.map(({ head, cell, num: isNumber }, i) => (
                  <td
                    key={head}
                    className={isNumber ? 'num' : undefined}
                    data-label={i ? t(head) : undefined}
                  >
                    {!i && to && (
                      <Link className="link" to={to}>
                        {cell(row)}
                      </Link>
                    )}
                    {!i && onOpen && (
                      <button type="button" className="link" onClick={() => onOpen(row)}>
                        {cell(row)}
                      </button>
                    )}
                    {(i > 0 || (!to && !onOpen)) && cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const useChange = (setParams) => (changes, replace) =>
  setParams(
    (old) => {
      const next = new URLSearchParams(old);
      next.delete('page');
      Object.entries(changes).forEach(([name, value]) => {
        if (name === 'user_id') next.delete('userId');
        if (value === null || value === undefined || value === '') next.delete(name);
        else next.set(name, value);
      });
      return next;
    },
    { replace }
  );

const chosen = (list, params) => ({
  applied: (list.filters || []).filter(({ name }) => read(params, name)),
  tab: list.tabs && (read(params, list.tabs.param) || '')
});

/** Tabs, search, order and filters of a list. What is chosen lives in the address. */
export const ListTools = ({ list, countOf = () => '', busy, onRefresh }) => {
  const [params, setParams] = useSearchParams();
  const [filtering, setFiltering] = useState(false);
  const change = useChange(setParams);
  const filters = list.filters || [];
  const { applied, tab } = chosen(list, params);
  const tabs = list.tabs && [
    ...(list.tabs.first ? [] : [{ id: '', name: m('All') }]),
    ...list.tabs.options
  ];
  const sort = params.get('sort') || list.sort || '';
  return (
    <>
      {list.tabs && (
        <Segments
          label={t('Show')}
          options={tabs.map(({ id, name }) => ({
            id,
            name: [t(name), countOf(id)].filter(Boolean).join(' ')
          }))}
          value={tab}
          onChange={(id) => change({ [list.tabs.param]: id, ...list.tabs.clears })}
        />
      )}
      <div className="tools">
        {!list.noSearch && (
          <Search value={params.get('q') || ''} onSearch={(q) => change({ q }, true)} />
        )}
        {list.sorts && (
          <>
            <label className="field">
              {t('Sort by')}
              <select
                value={sort.replace('-', '')}
                onChange={(event) =>
                  change({ sort: (sort[0] === '-' ? '-' : '') + event.target.value })
                }
              >
                {list.sorts.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {t(name)}
                  </option>
                ))}
              </select>
            </label>
            <Button onClick={() => change({ sort: sort[0] === '-' ? sort.slice(1) : `-${sort}` })}>
              {t('Reverse order')}
            </Button>
          </>
        )}
        {filters.length > 0 && <Button onClick={() => setFiltering(true)}>{t('Filters')}</Button>}
        <Button busy={busy} onClick={onRefresh}>
          {t('Refresh')}
        </Button>
      </div>
      {applied.length > 0 && (
        <div className="applied">
          {applied.map((filter) => (
            <button key={filter.name} type="button" onClick={() => change({ [filter.name]: null })}>
              {t(filter.label)}: {shownValue(filter, read(params, filter.name))} ×
            </button>
          ))}
          <button
            type="button"
            onClick={() => change(Object.fromEntries(applied.map(({ name }) => [name, null])))}
          >
            {t('Clear filters')}
          </button>
        </div>
      )}
      {filtering && (
        <FormPanel
          title={t('Filters')}
          initial={Object.fromEntries(
            filters.map(({ name }) => [name, read(params, name) || null])
          )}
          save={change}
          submit={t('Show')}
          onClose={() => setFiltering(false)}
        >
          {filters.map((filter) => (
            <FilterInput key={filter.name} filter={filter} />
          ))}
        </FormPanel>
      )}
    </>
  );
};

/**
 * `actions` are the buttons at the top, `head` is what stands above the tabs, `counts` holds the
 * number of every tab by its id; without it only the chosen tab shows one.
 */
export const List = ({ list, actions, head, counts, every, onRows }) => {
  const [params, setParams] = useSearchParams();
  const Heading = list.heading || 'h1';
  const isPhone = useIsPhone();
  const size = list.size || preferences().rows_per_page;
  const { data, loading, failed, reload } = useGet(list.url, queryOf(list, params, size, isPhone), {
    every,
    rows: list.name
  });
  // the rows of the last answer stay while another page or filter loads
  const last = useRef();
  if (data) last.current = data;
  const answer = data || (failed ? undefined : last.current);
  const answered = answer?.[list.name] || [];
  const rows = list.pick ? answered.filter((row) => list.pick(row, params)) : answered;
  const total = list.pick ? rows.length : answer?.total ?? rows.length;
  const page = Math.max(1, Number(params.get('page')) || 1);

  useEffect(() => {
    if (data) onRows?.(data[list.name]);
  }, [data, list.name, onRows]);

  const change = useChange(setParams);

  const end = useRef();
  const canLoadMore = isPhone && !loading && !failed && rows.length < total;
  useEffect(() => {
    if (!canLoadMore || !window.IntersectionObserver) return undefined;
    const seen = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && change({ page: page + 1 }, true)
    );
    seen.observe(end.current);
    return () => seen.disconnect();
  }, [canLoadMore, page]);

  const { applied, tab } = chosen(list, params);
  const countOf = (id) => {
    if (counts) return num(counts[id || list.tabs.all]);
    return id === tab && answer ? num(total) : '';
  };
  const clear = () =>
    change({
      q: null,
      ...(list.tabs && { [list.tabs.param]: null }),
      ...Object.fromEntries(applied.map(({ name }) => [name, null]))
    });

  return (
    <>
      <div className="top">
        <Heading>{t(list.title)}</Heading>
        {actions && <div className="actions">{actions}</div>}
      </div>
      {head}
      <ListTools list={list} countOf={countOf} busy={loading && Boolean(data)} onRefresh={reload} />
      {failed && data && (
        <Note red>
          {t('The list could not be refreshed. These rows may be out of date.')}{' '}
          <Button onClick={reload}>{t('Retry')}</Button>
        </Note>
      )}
      {!answer && failed && <Failed onRetry={reload} />}
      {!answer && !failed && <Loading />}
      {answer && rows.length > 0 && <Table list={list} rows={rows} stale={!data} />}
      {answer && !rows.length && (
        <div className="state">
          {applied.length || tab || params.get('q') ? (
            <>
              <h2>{t('Nothing matches')}</h2>
              <Button onClick={clear}>{t('Clear search and tabs')}</Button>
            </>
          ) : (
            <h2>{t('Nothing here yet')}</h2>
          )}
        </div>
      )}
      {rows.length > 0 && (
        <div className="pager">
          <span className="muted" ref={end}>
            {t('{from} to {to} of {total}', {
              from: num(isPhone ? 1 : (page - 1) * size + 1),
              to: num((isPhone ? 0 : (page - 1) * size) + rows.length),
              total: num(total)
            })}
          </span>
          <div className="actions">
            <Button disabled={page <= 1} onClick={() => change({ page: page - 1 })}>
              {t('Previous')}
            </Button>
            <Button disabled={page * size >= total} onClick={() => change({ page: page + 1 })}>
              {t('Next')}
            </Button>
          </div>
        </div>
      )}
    </>
  );
};

/** A list whose only action opens the form of a new record. `add` is the name of that button. */
export const ListWithForm = ({ list, add, Form }) => {
  const [adding, setAdding] = useState(false);
  return (
    <div className="ui">
      <List
        list={list}
        actions={
          <Button kind="pri" onClick={() => setAdding(true)}>
            {t(add)}
          </Button>
        }
      />
      {adding && <Form onClose={() => setAdding(false)} />}
    </div>
  );
};

/** The same list beside an open record. `search` is the address it was left with. */
export const SideList = ({ list, search, current }) => {
  const { data } = useGet(
    list.url,
    queryOf(list, new URLSearchParams(search), preferences().rows_per_page, false)
  );
  // a tab can become empty by what was done in the record
  if (data && !data[list.name]?.length) return null;
  return (
    <nav className="side ui" aria-label={t(list.title)}>
      {(data?.[list.name] || []).map((row) => {
        const [title, right, sub, subRight] = list.side(row);
        const to = list.open(row);
        return (
          <Row
            key={row.id}
            {...{ to, title, right, sub, subRight }}
            state={{ beside: true }}
            current={to.split('?')[0] === current}
          />
        );
      })}
    </nav>
  );
};
