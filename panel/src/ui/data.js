import { useCallback, useEffect, useRef, useState } from 'react';
import HttpService from 'components/httpService';

const listeners = new Set();

/** Every list and record on the screen is read again. Called after each saved change. */
export const refreshAll = () => [...listeners].forEach((listener) => listener());

const MOST = 100;

/** The server refuses more than 100 rows at once in some lists, so a longer one is read in parts. */
const readRows = async (read, query, name) => {
  const data = await read({ ...query, limit: Math.min(query.limit, MOST) });
  const rows = new Map(data[name].map((row) => [row.id, row]));
  let last = data[name].length;
  for (let from = MOST; from < query.limit && last === MOST; from += MOST) {
    const part = await read({
      ...query,
      offset: (query.offset || 0) + from,
      limit: Math.min(query.limit - from, MOST)
    });
    // a new row moves the others: one of them may come twice
    part[name].forEach((row) => rows.set(row.id, row));
    last = part[name].length;
  }
  return { ...data, [name]: [...rows.values()] };
};

/**
 * Reads `url` and again after `refreshAll`, and every `every` milliseconds. While the same thing is
 * read again, and when that fails, its old data stays; data of other parameters never does.
 * A `url` of null reads nothing. `rows` is the name of the rows of a list that may be long.
 */
export const useGet = (url, params, { every, rows } = {}) => {
  const key = url && JSON.stringify([url, params]);
  const [state, setState] = useState({});
  const request = useRef(0);

  const load = useCallback(() => {
    if (!key) return Promise.resolve();
    const mine = ++request.current;
    const [address, query] = JSON.parse(key);
    setState((old) => ({ ...(old.key === key ? old : { key }), loading: true }));
    const read = (part) =>
      HttpService()
        .get(address, { params: part })
        .then(({ data }) => data);
    return (query?.limit > MOST && rows ? readRows(read, query, rows) : read(query))
      .then((data) => mine === request.current && setState({ key, data }))
      .catch(
        (error) =>
          mine === request.current &&
          setState((old) => ({
            key,
            data: old.data,
            failed: true,
            missing: error?.response?.status === 404
          }))
      );
  }, [key, rows]);

  useEffect(() => {
    load();
    listeners.add(load);
    const timer = every && setInterval(load, every);
    return () => {
      request.current += 1;
      listeners.delete(load);
      clearInterval(timer);
    };
  }, [load, every]);

  const mine = state.key === key ? state : {};
  return {
    data: mine.data,
    failed: Boolean(mine.failed),
    missing: Boolean(mine.missing),
    loading: Boolean(key) && !mine.failed && (mine.loading ?? !mine.data),
    reload: load
  };
};
