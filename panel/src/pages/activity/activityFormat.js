import { periodParams } from 'pages/reports/periodUtils';
import { gb, listed, num, when } from 'ui/format';
import { m, t } from 'ui/i18n';
import { statusText } from 'ui/kit';
import { today } from 'utils/tehranDays';

const DEFAULT_DAYS = 30;

/** Without dates: the last 30 days, or everything when a number is searched. */
export const usesDefaultPeriod = (filters) =>
  !['start_date', 'end_date', 'order_id', 'payment_id', 'account_id'].some((name) => filters[name]);

export const toQuery = (filters, now = today()) => {
  const period = usesDefaultPeriod(filters)
    ? { start_date: now.subtract(DEFAULT_DAYS, 'day') }
    : filters;
  const query = { ...filters, ...periodParams(period) };
  return Object.fromEntries(Object.entries(query).filter(([, value]) => value));
};

export const actorText = ({ actor_type: type, actor_name: name }) => {
  if (type === 'customer') return t('Customer');
  if (type === 'admin') return name || t('Admin');
  return name ? t('System ({name})', { name }) : t('System');
};

/** A value of the details: dates in the admin's zone and calendar, traffic in GB. */
export const showValue = (name, value) => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? t('Yes') : t('No');
  if (['data_limit', 'ip_limit'].includes(name) && value === 0) return t('Unlimited');
  if (['data_limit', 'used_traffic'].includes(name)) return t('{size} GB', { size: gb(value, 2) });
  if (name === 'status') return statusText(value);
  if (Array.isArray(value)) return listed(...value.map((item) => showValue('', item))) || '—';
  if (/^\d{4}-\d\d-\d\dT/.test(value)) return when(value);
  if (typeof value === 'number') return /(^|_)id$/.test(name) ? String(value) : num(value);
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

export const RESULTS = {
  ok: [m('Done|result'), 'ok'],
  refused: [m('Refused'), 'wait'],
  failed: [m('Failed'), 'no']
};
