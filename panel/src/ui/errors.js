import { m, t } from './i18n';

// Texts of the server that carry a value. Those without one are looked up as they are.
const WITH_VALUES = [
  m('At most {limit} can be refunded for this order'),
  m('Not enough balance to place PAID order with total: {total}'),
  m('The price changed, it is now {price}'),
  m('There are {total} open orders right now'),
  m('There are {total} pending orders right now'),
  m('Too many tries. Try again in {seconds} seconds.'),
  m('Host Zone not found with id {id}'),
  m('Add the bot as an admin of {channel} first'),
  m('The tag {tag} must be written with a closing tag'),
  m('The tag {tag} is never closed'),
  m('The tag {tag} is not supported by Telegram'),
  m('The closing tag {tag} does not match'),
  m('The message must contain {code}'),
  m('The message is longer than {limit} characters'),
  m('The message is longer than {limit} visible characters'),
  m('The discount offer cannot be used: {status}'),
  m('The discount offer cannot be sent: {status}'),
  m('{code} can only be used in the renewal reminder'),
  m('{label} must be between {low} and {high}'),
  m('must have at most {length} characters')
].map((key) => {
  const names = [...key.matchAll(/\{(\w+)\}/g)].map(([, name]) => name);
  const pattern = key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '(.+)');
  return { key, names, pattern: new RegExp(`^${pattern}$`) };
});

/** A text of the server in the language of the panel; one the panel does not know stays as it is. */
export const serverText = (text) => {
  for (const { key, names, pattern } of WITH_VALUES) {
    const found = pattern.exec(text);
    if (found) return t(key, Object.fromEntries(names.map((name, i) => [name, found[i + 1]])));
  }
  return t(text);
};

const BY_STATUS = {
  403: m('You are not allowed to do this'),
  404: m('This record no longer exists'),
  405: m('This cannot be changed'),
  500: m('The server had a problem. Nothing was saved')
};

/** What to tell the admin about a refused request; null when it is already on the screen. */
export const errorText = (error) => {
  const { status, data } = error?.response || {};
  if (!status) return t('No connection to the server');
  if (status === 401 || data?.detail === 'password_change_required') return null;
  if (typeof data?.detail === 'string' && data.detail && status !== 500)
    return serverText(data.detail);
  if (Array.isArray(data?.detail))
    return data.detail
      .map(({ loc = [], msg = '' }) => `${loc[1] ?? ''} ${serverText(msg)}`)
      .join('. ');
  return t(BY_STATUS[status] || 'The request failed. Try again');
};

/** The messages of a 422 answer by the name of their field. */
export const fieldErrors = (error) => {
  const detail = error?.response?.data?.detail;
  if (!Array.isArray(detail)) return {};
  return Object.fromEntries(
    detail.map(({ loc = [], msg = '' }) => [loc[loc.length - 1], serverText(msg)])
  );
};

/**
 * For a request that must not be sent twice: without an answer, or when the server failed on the
 * way, it may have worked, so `text` says so.
 */
export const unsure = (text) => (error) => {
  if (error.response?.status < 500) throw error;
  throw Object.assign(new Error(), { response: { status: 409, data: { detail: text } } });
};
