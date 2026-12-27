import { visibleLength } from 'pages/campaigns/telegramHtml';
import { num } from 'ui/format';
import { t } from 'ui/i18n';

// Levels must start at 0, have strictly ascending from_count, and whole-number, non-negative points.
export const validateLevels = (levels) => {
  if (!Array.isArray(levels) || levels.length === 0) return t('Add at least one level.');

  for (let i = 0; i < levels.length; i++) {
    const { from_count: fromCount, points } = levels[i];
    if (!Number.isInteger(fromCount) || fromCount < 0)
      return t('Level {n}: enter how many friends.', { n: i + 1 });
    if (!Number.isInteger(points) || points < 0 || points > 1000000)
      return t('Level {n}: enter 0 to {max} points.', { n: i + 1, max: num(1000000) });
  }

  if (levels[0].from_count !== 0) return t('The first level must start at 0 friends.');

  for (let i = 1; i < levels.length; i++) {
    if (levels[i].from_count <= levels[i - 1].from_count)
      return t('Level {n}: enter more friends than level {before} has.', { n: i + 1, before: i });
  }

  return null;
};

// Mirrors src/referral/settings.py, so the form can say what is wrong before saving.
// Python's quote also encodes !'()*, which encodeURIComponent leaves as they are.
const encode = (value) =>
  encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
const longestLink = `https://t.me/${'x'.repeat(32)}?start=${'9'.repeat(19)}`;

export const shareTextFits = (text) => {
  const query = text.includes('{invite_link}')
    ? `url=${encode(text.split('{invite_link}').join(longestLink))}`
    : `url=${encode(longestLink)}&text=${encode(text)}`;
  return `https://t.me/share/url?${query}`.length <= 2048;
};

export const shareTextPlacementError = (text) => {
  if (!text.includes('{invite_link}')) return null;
  if (
    /[\p{L}\p{N}_]\{invite_link\}|\{invite_link\}(?:[\p{L}\p{N}_/=&#%+~-]|[.?][\p{L}\p{N}_])/u.test(
      text
    )
  )
    return t('Put a space or new line around {invite_link}.');
  if (text.trimStart().startsWith('@'))
    return t('With {invite_link}, the share text cannot start with @.');
  return null;
};

// What lands in the friend's message box: Telegram puts the link first unless the macro places it.
export const renderSharePreview = (text, link) =>
  text.includes('{invite_link}') ? text.split('{invite_link}').join(link) : `${link}\n${text}`;

export const inviteMessageFits = (message) => {
  const sent = String(message).split('{invite_link}').join('x'.repeat(64));
  const names = sent.split('{first_name}').length - 1;
  // a name is at most 32 characters: 192 once escaped, 64 once visible
  return [...sent].length + names * 180 <= 4096 && visibleLength(sent) <= 4096 - names * 64;
};
