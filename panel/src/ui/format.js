import dayjs from 'dayjs';
import { convertByteToInt, parseServerTime } from 'utils';
import { showClock, showDay, showMoment } from 'utils/moments';
import { digits, language, ltr, t } from './i18n';

const grouped = (value, decimals) =>
  digits(
    Math.abs(value).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    })
  );

/** A count or an amount: 1,250,000. A negative one keeps its sign in Persian too. */
export const num = (value, decimals = 0) => {
  const number = Number(value) || 0;
  const text = grouped(number, decimals);
  return number < 0 && /[1-9۱-۹]/.test(text) ? ltr(`−${text}`) : text;
};

/** A change of money, with its sign. */
export const plus = (value) => (Number(value) > 0 ? ltr(`+${num(value)}`) : num(value));

export const toman = (value) => `${num(value)} ${t('Toman')}`;

export const gb = (bytes, decimals = 1) => num(convertByteToInt(Number(bytes) || 0), decimals);

const NOTHING = '—';

export const when = (value) => (value ? digits(showMoment(value)) : NOTHING);
export const dayOf = (value) => (value ? digits(showMoment(value, { time: false })) : NOTHING);
export const clockOf = (value) => (value ? digits(showClock(value)) : NOTHING);
/** A whole day, `YYYY-MM-DD`, without a zone. */
export const day = (value) => digits(showDay(value));

export const days = (count) => t(count === 1 ? '{n} day' : '{n} days', { n: count });

/** How long something has waited since a server time. */
export const waited = (value, now = dayjs()) => {
  const minutes = Math.max(1, now.diff(parseServerTime(value), 'minute'));
  if (minutes < 60) return t('{n} min', { n: minutes });
  if (minutes < 1440) return t('{h} h {n} min', { h: Math.floor(minutes / 60), n: minutes % 60 });
  return days(Math.floor(minutes / 1440));
};

/** What is left of an account: `ended` when its date has passed. */
export const timeLeft = ({ expired_at: end }, now = dayjs()) => {
  if (!end) return { text: t('No expiry'), ended: false };
  const left = Math.ceil(parseServerTime(end).diff(now, 'day', true));
  if (left <= 0) return { text: t('Ended {day}', { day: dayOf(end) }), ended: true };
  return { text: left === 1 ? t('Last day') : t('{n} days left', { n: left }), ended: false };
};

export const usage = ({ used_traffic: used, data_limit: limit }) =>
  limit
    ? t('{used} of {limit} GB', { used: gb(used), limit: gb(limit, 0) })
    : t('{used} GB, unlimited', { used: gb(used) });

export const userName = (user) =>
  [user?.first_name, user?.last_name].filter(Boolean).join(' ') ||
  user?.full_name ||
  user?.username ||
  (user?.id ? t('User #{id}', { id: String(user.id) }) : t('No name'));

export const id = (value) => ltr(`#${digits(value)}`);

/** Short facts in one line. Each part keeps its own direction. */
export const listed = (...parts) =>
  parts
    .filter(Boolean)
    .map((part) => `\u2068${part}\u2069`)
    .join(language() === 'fa' ? '، ' : ', ');

const ENTITIES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' };
/** A message of the bot without its Telegram tags. */
export const plain = (html) =>
  String(html ?? '')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(lt|gt|quot|amp);/g, (entity) => ENTITIES[entity]);

/** The name a duplicate starts with. It is saved, so it carries no marks for the screen. */
export const copyName = (name) => t('{name} (copy)', { name }).replace(/[\u2068\u2069]/g, '');
