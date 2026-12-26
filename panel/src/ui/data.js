import { useCallback, useEffect, useRef, useState } from 'react';
import HttpService from 'components/httpService';

const listeners = new Set();

/** Every list and record on the screen is read again. Called after each saved change. */
export const refreshAll = () => [...listeners].forEach((listener) => listener());

/**
 * Reads `url` and again after `refreshAll`, and every `every` milliseconds. While the same thing is
 * read again, and when that fails, its old data stays; data of other parameters never does.
 * A `url` of null reads nothing.
 */
export const useGet = (url, params, { every } = {}) => {
  const key = url && JSON.stringify([url, params]);
  const [state, setState] = useState({});
  const request = useRef(0);

  const load = useCallback(() => {
    if (!key) return Promise.resolve();
    const mine = ++request.current;
    const [address, query] = JSON.parse(key);
    setState((old) => ({ ...(old.key === key ? old : { key }), loading: true }));
    return HttpService()
      .get(address, { params: query })
      .then(({ data }) => mine === request.current && setState({ key, data }))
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
  }, [key]);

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
