import { visibleLength } from '../campaigns/telegramHtml';
import { days as daysText, num } from 'ui/format';
import { m, t } from 'ui/i18n';
import { serverText } from 'ui/errors';

export const KINDS = {
  renew_early: { title: m('Renew early'), renewOnly: true },
  test_to_paid: { title: m('Test to paid'), renewOnly: false },
  win_back: { title: m('Win back'), renewOnly: false }
};

// The same limits as the server (spec section 6).
export const RANGES = {
  renew_early: { days: [3, 14] },
  test_to_paid: { days: [0, 14] },
  win_back: { days: [7, 365], repeat_days: [30, 365] },
  daily_limit: [1, 1000]
};

export const CODE_TOKEN = '{discount_code}';
const NAME_TOKEN = '{first_name}';
const SERVICE_TOKEN = '{service_name}';
const DAYS_TOKEN = '{days_left}';
const TEXT_LIMIT = 4096;

const count = (text, token) => text.split(token).length - 1;

export const summary = ({ kind, days, repeat_days: repeatDays }) => {
  const time = daysText(days);
  if (kind === 'renew_early')
    return t('Sent {time} before a service ends, unless it is already renewed.', { time });
  if (kind === 'test_to_paid')
    return days === 0
      ? t('Sent when a free test ends, if they never bought.')
      : t('Sent {time} after a free test ends, if they never bought.', { time });
  return t(
    "Sent {time} after a customer's last service ended, if they have no active service. Repeats every {repeat}, at most 3 times.",
    { time, repeat: daysText(repeatDays ?? 90) }
  );
};

export const percent = (used, sent) => (sent > 0 ? Math.round((100 * used) / sent) : 0);

export const confirmText = (matching, limit, hasRules) =>
  [
    matching === 1
      ? t('1 customer matches now.')
      : t('{n} customers match now.', { n: num(matching) }),
    matching > limit
      ? t('Up to {n} are sent per day, so the rest follow on the next days.', { n: num(limit) })
      : t('Up to {n} are sent per day.', { n: num(limit) }),
    hasRules && t("The count does not apply the offer's own rules, so fewer may receive it.")
  ]
    .filter(Boolean)
    .join(' ');

// What the card says when it is on but cannot send.
export const notSending = ({ enabled, blocked_reason: reason }) =>
  enabled && reason ? t('On, but not sending: {reason}', { reason: serverText(reason) }) : null;

// Same arithmetic as the server's validate_message: every placeholder counts as its longest value.
export const messageLength = (message) => {
  const names = count(message, NAME_TOKEN);
  const codes = count(message, CODE_TOKEN);
  const services = count(message, SERVICE_TOKEN);
  const days = count(message, DAYS_TOKEN);
  const visible = visibleLength(message) + names * 64 + codes * 32 + services * 128 + days * 2;
  const raw =
    [...message].length +
    names * (192 - NAME_TOKEN.length) +
    codes * (32 - CODE_TOKEN.length) +
    services * (384 - SERVICE_TOKEN.length) +
    days * (2 - DAYS_TOKEN.length);
  return { visible, raw, limit: TEXT_LIMIT, over: visible > TEXT_LIMIT || raw > TEXT_LIMIT };
};

export const messageProblems = (kind, message) => {
  const problems = [];
  if (!message.includes(CODE_TOKEN))
    problems.push(t('The message must contain {code}', { code: CODE_TOKEN }));
  if (!KINDS[kind].renewOnly) {
    [SERVICE_TOKEN, DAYS_TOKEN].forEach((token) => {
      if (message.includes(token)) {
        problems.push(t('{code} can only be used in the renewal reminder', { code: token }));
      }
    });
  }
  if (messageLength(message).over)
    problems.push(t('The message is longer than {limit} characters', { limit: num(TEXT_LIMIT) }));
  return problems;
};

/** The problem of each setting, by the name of its field. */
export const settingsProblems = (kind, values) => {
  const { days, repeat_days: repeat } = RANGES[kind];
  const ranges = { days, ...(repeat && { repeat_days: repeat }), daily_limit: RANGES.daily_limit };
  return Object.fromEntries(
    Object.entries(ranges)
      .filter(([name, [low, high]]) => {
        const value = values[name];
        return !Number.isInteger(value) || value < low || value > high;
      })
      .map(([name, [low, high]]) => [
        name,
        t('Enter a whole number from {low} to {high}.', { low, high: num(high) })
      ])
  );
};

// The preview fills the renewal-only placeholders; the code and name go through Preview itself.
export const sampleText = (kind, message, days) =>
  KINDS[kind].renewOnly
    ? message.split(SERVICE_TOKEN).join('Sample service').split(DAYS_TOKEN).join(String(days))
    : message;
