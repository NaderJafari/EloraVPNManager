import dayjs from 'dayjs';
import { serverText } from 'ui/errors';
import { waited, when } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Chip, Two } from 'ui/kit';
import { parseServerTime } from 'utils';
import OWN_FORMATS, { typeName } from './ownFormats';

// `text` is the English one, to compare with; `note` is in the language of the panel
const state = (text, tone = '', note = '') => ({ text, tone, note });

export const ON = m('On');
export const MAY_WORK = m('Off, accounts may still work on the server');
const turningOff = state(m('Turning off'), 'wait');
const mayWork = state(MAY_WORK, 'wait');

/** Whether the accounts of an inbound are on; `accounts_off` is what x-ui still has to do. */
export const accountsState = ({ enable, accounts_off: off, host }) => {
  if (enable && host.enable) return state(ON, 'ok');
  if (off === 'pending') return turningOff;
  if (off !== 'done') return mayWork;
  // its own switch is on: it comes back with the host
  return state(enable ? m('Off: host is off') : m('Off'));
};

/** The same for a host, by its own switch: an on host may have an inbound still turning off. */
export const hostAccounts = ({ enable, accounts_off: off }) => {
  if (enable) return state(ON, 'ok');
  if (off === 'pending') return turningOff;
  return off === 'unknown' ? mayWork : state(m('Off'));
};

/** What x-ui says about an inbound. */
export const inboundState = (inbound) => {
  const { host, x_ui_state: found, type, protocol } = inbound;
  if (!host.enable) return state(m('Host is off'));
  if (found === 'missing')
    return state(
      m('Missing in x-ui'),
      'no',
      t('Not found since {time}. Accounts are not changed.', { time: when(inbound.missing_since) })
    );
  if (found === 'other_type')
    return state(
      m('Other type in x-ui'),
      'no',
      t(
        'x-ui now has {type} under this ID. Accounts are not changed. If the inbound has another ID in x-ui now, edit the ID here. Removing it also deletes its links.',
        { type: typeName(inbound.other_protocol) }
      )
    );
  if (host.last_error) {
    const { last_contact_at: since } = host;
    const reason = serverText(host.last_error);
    return state(
      m('Not reached'),
      'wait',
      since ? `${t('Since {time}.', { time: when(since) })} ${reason}` : reason
    );
  }
  if (found === 'not_read') return state(m('Not read yet'));
  if (found === 'off') return state(m('Off in x-ui'), 'wait');
  return state(
    m('OK'),
    'ok',
    // the server saves these types as vless
    type === protocol || OWN_FORMATS[protocol]
      ? ''
      : t('Entered as {type}, x-ui says {protocol}.', {
          type: typeName(type),
          protocol: typeName(protocol)
        })
  );
};

/** When Elora last reached a host, as `{ text, note }` in the language of the panel. */
export const hostContact = ({ last_contact_at: last, last_error: error }, now = dayjs()) => {
  const note = error ? serverText(error) : '';
  if (!last) return { text: t('Never'), failed: Boolean(error), note };
  if (error)
    return { text: t('Not reached since {time}', { time: when(last) }), failed: true, note };
  // the server's clock may be a little ahead: below one minute covers that too
  if (now.diff(parseServerTime(last), 'minute') < 1) return { text: t('Just now'), note };
  return { text: t('{time} ago', { time: waited(last, now) }), note };
};

export const SHOWN = m('Shown');
/** Whether customers get a link; the same rule as `/sub` in the server. */
export const linkState = (link, inbound) => {
  if (!link.enable) return state(m('Not shown: link is off'));
  if (!inbound.enable) return state(m('Not shown: accounts are off'));
  if (!inbound.host.enable) return state(m('Not shown: host is off'));
  if (!link.pinned && inbound.off_in_x_ui) return state(m('Not shown: off in x-ui'));
  if (link.problem) return state(m('Not shown: has a problem'), 'no');
  return link.develop ? state(m('Test only'), 'wait') : state(SHOWN, 'ok');
};

/** A state in words, with what it means below it. */
export const State = ({ text, tone, note }) => (
  <Two sub={note}>
    <Chip tone={tone}>{t(text)}</Chip>
  </Two>
);

export const Contact = ({ host }) => {
  const { text, failed, note } = hostContact(host);
  return <Two sub={note}>{failed ? <Chip tone="wait">{text}</Chip> : text}</Two>;
};
