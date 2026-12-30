import { m, t } from 'ui/i18n';

export const SEGMENTS = [
  { id: 'all', label: m('All users'), needsDays: false },
  { id: 'active', label: m('Users with an active service'), needsDays: false },
  { id: 'has_balance', label: m('Users with a balance'), needsDays: false },
  { id: 'expired_recently', label: m('Expired in the last {n} days'), needsDays: true },
  { id: 'expiring_soon', label: m('Expiring in the next {n} days'), needsDays: true },
  { id: 'never_bought', label: m('Never bought'), needsDays: false },
  { id: 'lapsed_buyers', label: m('Bought before, not in the last {n} days'), needsDays: true }
];

export const needsDays = (segment) => Boolean(SEGMENTS.find(({ id }) => id === segment)?.needsDays);
export const daysValid = (days) => Number(days) >= 1 && Number(days) <= 365;

export const segmentLabel = (segment, days) => {
  const found = SEGMENTS.find((s) => s.id === segment);
  if (!found) return segment;
  return t(found.label, { n: Number(days) || '…' });
};

const formatMinutes = (minutes) => {
  if (minutes < 60) return t('about {n} min', { n: minutes });
  const hours = Math.floor(minutes / 60);
  return t('about {h} h {n} min', { h: hours, n: minutes % 60 });
};

// The job sends about `perMinute` messages a minute (60 by default).
export const deliveryEstimate = (count, perMinute = 60) => {
  if (count <= perMinute) return t('under a minute');
  return formatMinutes(Math.ceil(count / perMinute));
};

// Telegram limits: 4096 for text, 1024 for a photo caption. Each {first_name}
// can be a 32-character name, 64 UTF-16 units, so every placeholder keeps 64 back.
// Each {discount_code} keeps 32 back, the longest code. Each {invite_link} becomes
// up to 64 characters: 51 more than the 13 that are counted already.
export const limitFor = ({ hasPhoto = false, placeholders = 0, codes = 0, links = 0 } = {}) => {
  const base = hasPhoto ? 1024 : 4096;
  return base - placeholders * 64 - codes * 32 - links * 51;
};

export const CODE_TOKEN = '{discount_code}';
export const LINK_TOKEN = '{invite_link}';
export const countCodes = (text) => text.split(CODE_TOKEN).length - 1;
