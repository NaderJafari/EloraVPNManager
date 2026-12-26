import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { errorText } from './errors';
import { num, toman, userName } from './format';
import { m, t } from './i18n';

export const Button = ({ kind = '', to, busy, children, ...props }) => {
  const className = `btn ${kind}`.trim();
  if (to)
    return (
      <Link className={className} to={to} {...props}>
        {children}
      </Link>
    );
  return (
    <button
      type="button"
      className={className}
      {...props}
      disabled={busy || props.disabled}
      aria-busy={busy || undefined}
    >
      {busy ? t('Working…') : children}
    </button>
  );
};

export const Chip = ({ tone = '', children }) => (
  <span className={`chip ${tone}`.trim()}>{children}</span>
);

const STATUS = {
  OPEN: [m('Open'), 'wait'],
  PENDING: [m('Pending'), 'wait'],
  CANCELED: [m('Canceled'), ''],
  PAID: [m('Paid'), 'ok'],
  COMPLETED: [m('Completed'), 'ok'],
  pending: [m('Pending'), 'wait'],
  canceled: [m('Canceled'), ''],
  failed: [m('Failed'), 'no'],
  sent: [m('Sent'), 'ok'],
  sending: [m('Sending'), 'wait'],
  completed: [m('Completed'), 'ok']
};
export const statusText = (value) => (STATUS[value] ? t(STATUS[value][0]) : value);
export const Status = ({ value }) => <Chip tone={STATUS[value]?.[1]}>{statusText(value)}</Chip>;
export const OnOff = ({ on }) => <Chip tone={on ? 'ok' : ''}>{on ? t('On') : t('Off')}</Chip>;

/** A name in any script, kept apart from the text around it. */
export const Name = ({ user }) => <bdi>{userName(user)}</bdi>;

export const Amount = ({ value, unit }) => (
  <span className={value < 0 ? 'bad' : undefined}>{unit ? toman(value) : num(value)}</span>
);

export const Two = ({ children, sub }) => (
  <>
    {children}
    {sub && (
      <>
        <br />
        <span className="muted small">{sub}</span>
      </>
    )}
  </>
);

export const Note = ({ red, children }) => (
  <div className={red ? 'note red' : 'note'} role={red ? 'alert' : undefined}>
    {children}
  </div>
);

/** `[label, value]` pairs; an empty pair is left out. */
export const Facts = ({ rows }) => (
  <dl className="facts">
    {rows.filter(Boolean).map(([label, value], i) => (
      <div key={i}>
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);

/** `[label, value, isTotal]` lines of a sum. */
export const Sums = ({ rows }) => (
  <div className="sums">
    {rows.filter(Boolean).map(([label, value, total]) => (
      <p key={label} className={total ? 'total' : undefined}>
        <span>{label}</span>
        <span>{value}</span>
      </p>
    ))}
  </div>
);

export const Row = ({ to, state, title, right, sub, subRight, current }) => (
  <Link className="row" to={to} state={state} aria-current={current || undefined}>
    <span>
      <strong>{title}</strong>
    </span>
    <span>{right}</span>
    <span className="muted small">{sub}</span>
    <span className="muted small">{subRight}</span>
  </Link>
);

export const Loading = () => (
  <div role="status" aria-label={t('Loading')}>
    <div className="waiting-line" />
    <div className="waiting-line" />
    <div className="waiting-line" />
  </div>
);

export const Failed = ({ onRetry, children }) => (
  <div className="state" role="alert">
    <h2>{children || t('This could not be loaded')}</h2>
    <p>{t('Check your connection and try again.')}</p>
    <Button onClick={onRetry}>{t('Retry')}</Button>
  </div>
);

export const Bar = ({ percent, hot = percent > 80 }) => (
  <div className={hot ? 'bar hot' : 'bar'}>
    <i style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
  </div>
);

/** One choice out of a few, as a row of buttons. */
export const Segments = ({ label, options, value, onChange }) => (
  <div className="segs" role="group" aria-label={label}>
    {options.map(({ id, name }) => (
      <button
        key={String(id)}
        type="button"
        aria-pressed={id === value}
        onClick={() => onChange(id)}
      >
        {name}
      </button>
    ))}
  </div>
);

/** Copies a text and says so. A page without https has no clipboard: then it says that. */
export const copyText = (text, done) =>
  Promise.resolve()
    .then(() => navigator.clipboard.writeText(text))
    .then(() => notify(done))
    .catch(() =>
      toast(t('Copying failed. Select the text and copy it by hand.'), {
        className: 'toast ui failed'
      })
    );

export const notify = (text) => toast(text, { className: 'toast ui' });
export const notifyError = (error) => {
  const text = errorText(error);
  // one id, so that several failed requests show one message
  if (text) toast(text, { className: 'toast ui failed', id: text, ariaProps: { role: 'alert' } });
};
