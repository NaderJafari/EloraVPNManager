import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import HttpService from 'components/httpService';
import { refreshAll } from './data';
import { codeOf, errorText } from './errors';
import { t } from './i18n';
import { Button, notify, notifyError } from './kit';
import { useLeave } from './leave';

/** Without `onClose` only a button inside it closes it. */
export const Dialog = ({ title, wide, onClose, children }) => {
  const box = useRef();
  useLeave(box, document.body);
  const id = useId();
  useEffect(() => {
    const { current } = box;
    if (current.showModal) current.showModal();
    else current.setAttribute('open', ''); // jsdom has no showModal
    return () => current.close?.();
  }, []);
  return (
    <dialog
      ref={box}
      className={wide ? 'dialog wide ui' : 'dialog ui'}
      aria-labelledby={id}
      // Chrome lets a second Escape close a dialog that refused the first one
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onClose?.();
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
    >
      <h1 id={id}>{title}</h1>
      {children}
    </dialog>
  );
};

// what `run` answers when another question took the place of this one
const STAY = Symbol('stay');

/**
 * Asks before `run`, which returns a promise. The dialog stays open while that runs and when it
 * fails. `texts` are paragraphs. `consent` is a sentence to tick before the button works, for a
 * second question that a double click on the first must not answer.
 */
export const Confirm = ({ title, texts = [], ok, bad, consent, run, onClose, children }) => {
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const confirm = () => {
    setBusy(true);
    Promise.resolve(run())
      .then((answer) => answer === STAY || onClose())
      .catch((error) => {
        notifyError(error);
        setBusy(false);
      });
  };
  return (
    <Dialog title={title} onClose={busy ? undefined : onClose}>
      {texts.map((text) => (
        <p key={text}>{text}</p>
      ))}
      {children && <p>{children}</p>}
      {consent && (
        <label className="check">
          <input
            type="checkbox"
            autoFocus
            checked={agreed}
            onChange={({ target }) => setAgreed(target.checked)}
          />
          {consent}
        </label>
      )}
      <div className="actions">
        <Button
          kind={bad ? 'del' : 'pri'}
          busy={busy}
          disabled={Boolean(consent) && !agreed}
          onClick={confirm}
        >
          {ok}
        </Button>
        <Button disabled={busy} onClick={onClose}>
          {t('Cancel')}
        </Button>
      </div>
    </Dialog>
  );
};

/** `ask(question)` shows a `Confirm` with these props and answers whether the admin agreed. */
export const useAsk = () => {
  const [question, setQuestion] = useState(null);
  const count = useRef(0);
  const ask = (props) =>
    new Promise((resolve) => setQuestion({ props, resolve, key: ++count.current }));
  const close = () => {
    question.resolve(false);
    // the next question may be there already
    setQuestion((now) => (now === question ? null : now));
  };
  return [
    ask,
    question && (
      <Confirm
        key={question.key}
        {...question.props}
        run={() => question.resolve(true)}
        onClose={close}
      />
    )
  ];
};

/** The question after x-ui could not delete the accounts of `name`; `reason` is the server's. */
export const eloraOnly = (name, reason) => ({
  title: t('Remove {name} from Elora only?', { name }),
  texts: [reason, t('The accounts then stay on the server and may still work there.')],
  ok: t('Remove from Elora only'),
  consent: t('I understand that the accounts stay on the server'),
  bad: true
});
export const NOT_REMOVED = 'accounts_not_removed';

/** Asks before the record at `url` is deleted, then goes back to its `list`. */
export const Remove = ({ name, url, list, onClose, children }) => {
  const navigate = useNavigate();
  const [refused, setRefused] = useState(null);
  const remove = (config) =>
    HttpService()
      .delete(url, ...(config ? [config] : []))
      .then(() => {
        notify(t('Deleted.'));
        navigate(list);
        refreshAll();
      });
  if (refused)
    return (
      <Confirm
        key="elora-only" // a new question: the first one is still busy
        {...eloraOnly(name, refused)}
        run={() => remove({ params: { elora_only: true } })}
        onClose={onClose}
      />
    );
  const tryIt = () =>
    remove().catch((error) => {
      if (codeOf(error) !== NOT_REMOVED) throw error;
      setRefused(errorText(error));
      return STAY;
    });
  return (
    <Confirm
      title={t('Delete “{name}”?', { name })}
      ok={t('Delete')}
      bad
      run={tryIt}
      onClose={onClose}
    >
      {children}
    </Confirm>
  );
};
