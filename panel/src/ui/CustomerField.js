import { useEffect, useRef, useState } from 'react';
import { useField } from 'formik';
import SEGMENTS from 'pages/users/segments';
import { getFullUser, lookupUsers } from 'services/usersService';
import { latinDigits } from 'utils/latinDigits';
import { digits, ltr, m, t } from './i18n';
import { Amount, Button, Chip, Name, Segments } from './kit';

const PART = 30;
const SORTS = [
  { id: '-modified', name: m('Recently updated') },
  { id: '-created', name: m('Newest') },
  { id: 'first_name', name: m('Name A–Z') },
  { id: '-balance', name: m('Highest balance') },
  { id: 'balance', name: m('Lowest balance') }
];

const joined = (...parts) => parts.filter(Boolean).join(' · ');
const chatOf = ({ telegram_chat_id: chat }) => chat && `${t('Chat ID')} ${ltr(chat)}`;
const phoneAndId = (user) =>
  joined(user.phone_number && ltr(digits(user.phone_number)), ltr(`#${digits(user.id)}`));

export const contactOf = (user) =>
  joined(
    user.telegram_username ? ltr(`@${user.telegram_username}`) : chatOf(user),
    phoneAndId(user)
  );

/** The same with a link that opens the chat, for a place that is not a link itself. */
export const Contact = ({ user }) => (
  <>
    {user.telegram_username && (
      <>
        <a
          className="link"
          href={`https://t.me/${user.telegram_username}`}
          target="_blank"
          rel="noreferrer"
        >
          {ltr(`@${user.telegram_username}`)}
        </a>
        {' · '}
      </>
    )}
    {joined(chatOf(user), phoneAndId(user))}
  </>
);

/** Search, sort and quick filters over all customers. `onPick` gets the full record. */
export const CustomerList = ({ onPick }) => {
  const [text, setText] = useState('');
  const [query, setQuery] = useState({ q: '', sort: SORTS[0].id, segment: 'all' });
  const [page, setPage] = useState({ users: [], more: false, state: 'loading' });
  const [picking, setPicking] = useState(null);
  const [pickFailed, setPickFailed] = useState(false);
  const request = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      const q = latinDigits(text).trim().replace(/^@/, '');
      setQuery((old) => (old.q === q ? old : { ...old, q }));
    }, 300);
    return () => clearTimeout(timer);
  }, [text]);

  const load = (offset) => {
    const mine = ++request.current;
    setPage((old) => ({ ...old, state: 'loading' }));
    lookupUsers({ ...query, q: query.q || undefined, offset, limit: PART })
      .then((users) => {
        if (mine !== request.current) return;
        setPage((old) => ({
          users: offset ? [...old.users, ...users] : users,
          more: users.length === PART,
          state: ''
        }));
      })
      .catch(
        () =>
          mine === request.current &&
          setPage((old) => ({ ...old, users: offset ? old.users : [], state: 'failed' }))
      );
  };
  useEffect(() => {
    load(0);
    return () => {
      request.current += 1;
    };
  }, [query]);

  const pick = (id) => {
    setPicking(id);
    setPickFailed(false);
    getFullUser(id)
      .then(onPick)
      .catch(() => {
        setPicking(null);
        setPickFailed(true);
      });
  };

  return (
    <div className="pick">
      <input
        type="search"
        dir="auto"
        aria-label={t('Search a customer')}
        placeholder={t('Name, username, phone or number')}
        value={text}
        onChange={(event) => setText(event.target.value)}
        // the search is inside a form, which Enter would send
        onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
      />
      <Segments
        label={t('Show')}
        options={SEGMENTS.map((segment) => ({ ...segment, name: t(segment.name) }))}
        value={query.segment}
        onChange={(segment) => setQuery((old) => ({ ...old, segment }))}
      />
      <select
        aria-label={t('Sort customers')}
        value={query.sort}
        onChange={(event) => setQuery((old) => ({ ...old, sort: event.target.value }))}
      >
        {SORTS.map((sort) => (
          <option key={sort.id} value={sort.id}>
            {t(sort.name)}
          </option>
        ))}
      </select>
      {pickFailed && (
        <p className="error" role="alert">
          {t('Could not load that customer. Choose them again.')}
        </p>
      )}
      <div aria-busy={page.state === 'loading'}>
        {page.users.map((user) => (
          <button
            key={user.id}
            type="button"
            className="row"
            disabled={picking === user.id}
            onClick={() => pick(user.id)}
          >
            <span>
              <Name user={user} /> {user.banned && <Chip tone="no">{t('Banned')}</Chip>}
              {!user.enable && !user.banned && <Chip>{t('Disabled')}</Chip>}
              <br />
              <span className="muted small">{contactOf(user)}</span>
            </span>
            <span>
              <Amount value={user.balance} />
            </span>
          </button>
        ))}
        {page.state === 'loading' && <p role="status">{t('Loading')}</p>}
        {page.state === '' && !page.users.length && <p>{t('Nobody found.')}</p>}
        {page.state === 'failed' && (
          <p className="error" role="alert">
            {t('Customers could not be loaded.')}{' '}
            <Button onClick={() => load(page.users.length)}>{t('Retry')}</Button>
          </p>
        )}
        {page.more && !page.state && (
          <div className="actions">
            <Button onClick={() => load(page.users.length)}>{t('Load more')}</Button>
          </div>
        )}
      </div>
    </div>
  );
};

/** A form field that holds the number of a customer. `onPick` gets the full record, or null. */
export const CustomerField = ({ name, label, required, onPick, disabled }) => {
  const [field, meta, helpers] = useField(name);
  const [user, setUser] = useState(null);
  const value = Number(field.value) || 0;
  const known = user?.id === value ? user : null;

  useEffect(() => {
    if (!value || known) return undefined;
    let live = true;
    getFullUser(value)
      .then((found) => live && setUser(found))
      .catch(() => {}); // the number is shown instead of the name
    return () => {
      live = false;
    };
  }, [value, known]);

  return (
    <fieldset className="field">
      <legend>
        {label}
        {required && <span className="muted"> {t('required')}</span>}
      </legend>
      {value ? (
        <div className="option">
          <span>
            {known ? <Name user={known} /> : ltr(`#${digits(value)}`)}
            <br />
            {known && (
              <span className="small">
                <Contact user={known} />
              </span>
            )}
          </span>
          {!disabled && (
            <Button
              onClick={() => {
                helpers.setValue(null);
                onPick?.(null);
              }}
            >
              {t('Change')}
            </Button>
          )}
        </div>
      ) : (
        <CustomerList
          onPick={(picked) => {
            setUser(picked);
            helpers.setValue(picked.id);
            onPick?.(picked);
          }}
        />
      )}
      {meta.touched && meta.error && (
        <span className="error" role="alert">
          {t(meta.error)}
        </span>
      )}
    </fieldset>
  );
};
