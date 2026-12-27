import { listed } from 'ui/format';
import { t } from 'ui/i18n';
import { fieldName } from 'ui/names';

const shown = (value) => {
  if (value === true) return t('yes');
  if (value === false) return t('no');
  return value == null || value === '' ? t('empty') : String(value);
};

// { name: { old, new } } of what was changed; ids beside them are not changes
const changes = (details) => {
  const list = Object.entries(details || {})
    .filter(([, change]) => change && typeof change === 'object' && 'new' in change)
    .map(([name, change]) =>
      t('{field}: {old} to {new}', {
        field: fieldName(name).toLowerCase(),
        old: shown(change.old),
        new: shown(change.new)
      })
    );
  return list.length ? ` (${listed(...list)})` : '';
};

const who = ({ actor, details }) =>
  actor ||
  (details?.telegram_id
    ? t('Telegram account {id}', { id: String(details.telegram_id) })
    : t('Someone'));
const people = (row) => ({ who: who(row), whom: row.target || t('an admin') });
const number = (id) => (id == null ? '' : `#${id}`);
const isOwn = ({ actor, target }) => !target || actor === target;
const role = (name) => t(name === 'owner' ? 'owner' : 'admin');

/** One sentence for each action the server records. */
export const ACTIONS = {
  sign_in: (row) => t('{who} signed in', people(row)),
  sign_in_throttled: ({ actor }) =>
    actor
      ? t('Too many failed sign-ins as {who}', { who: actor })
      : t('Too many failed sign-ins with an unknown username'),
  admin_created: (row) =>
    row.details?.role
      ? t('{who} added {whom} as {role}', { ...people(row), role: role(row.details.role) })
      : t('{who} added {whom}', people(row)),
  admin_edited: (row) =>
    (row.actor && row.actor === row.target
      ? t('{who} edited their own details', people(row))
      : t('{who} edited the details of {whom}', people(row))) + changes(row.details),
  role_changed: (row) =>
    row.details
      ? t('{who} changed the role of {whom} from {old} to {new}', {
          ...people(row),
          old: role(row.details.old),
          new: role(row.details.new)
        })
      : t('{who} changed the role of {whom}', people(row)),
  admin_enabled: (row) => t('{who} enabled {whom}', people(row)),
  admin_disabled: (row) => t('{who} disabled {whom}', people(row)),
  password_changed: (row) => t('{who} changed their own password', people(row)),
  password_reset: (row) => t('{who} reset the password of {whom}', people(row)),
  signed_out_everywhere: (row) => t('{who} signed out everywhere', people(row)),
  telegram_linked: (row) =>
    t('{who} linked Telegram {new}', { ...people(row), new: row.details?.new ?? '' }).trim() +
    (row.details?.old ? t(', instead of Telegram {old}', { old: String(row.details.old) }) : ''),
  telegram_unlinked: (row) =>
    (isOwn(row)
      ? t('{who} unlinked their own Telegram', people(row))
      : t('{who} unlinked the Telegram of {whom}', people(row))) +
    (row.details?.old ? ` (${row.details.old})` : ''),
  settings_changed: (row) =>
    t('{who} changed settings', people(row)) +
    (row.details?.keys ? `: ${row.details.keys.join(', ')}` : ''),
  payment_account_created: (row) => bankAccount(t('{who} added bank account {id}', bank(row)), row),
  payment_account_edited: (row) => bankAccount(t('{who} edited bank account {id}', bank(row)), row),
  payment_account_deleted: (row) =>
    bankAccount(t('{who} deleted bank account {id}', bank(row)), row),
  order_edited: (row) =>
    t('{who} edited order {id}', { ...people(row), id: number(row.details?.order_id) }).trim() +
    changes(row.details),
  first_owner_created: (row) =>
    t('The first owner {whom} was created from the server settings', people(row)),
  owner_recovered: (row) =>
    row.details?.created
      ? t('The owner {whom} was created with the server command', people(row))
      : t('The owner {whom} was recovered with the server command', people(row))
};

const bank = (row) => ({ ...people(row), id: number(row.details?.payment_account_id) });
const bankAccount = (text, row) => text.trim() + changes(row.details);

export const activityText = (row) =>
  Object.hasOwn(ACTIONS, row.action) ? ACTIONS[row.action](row) : `${who(row)}: ${row.action}`;
