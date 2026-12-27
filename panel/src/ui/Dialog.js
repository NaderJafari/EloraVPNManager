import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import HttpService from 'components/httpService';
import { refreshAll } from './data';
import { t } from './i18n';
import { Button, notify, notifyError } from './kit';
import { useLeave } from './leave';

/** Without `onClose` only a button inside it closes it. */
export const Dialog = ({ title, onClose, children }) => {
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
      className="dialog ui"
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

/** Asks before `run`, which returns a promise. The dialog stays open when that fails. */
export const Confirm = ({ title, ok, bad, run, onClose, children }) => {
  const [busy, setBusy] = useState(false);
  const confirm = () => {
    setBusy(true);
    Promise.resolve(run())
      .then(onClose)
      .catch((error) => {
        notifyError(error);
        setBusy(false);
      });
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{children}</p>
      <div className="actions">
        <Button kind={bad ? 'del' : 'pri'} busy={busy} onClick={confirm}>
          {ok}
        </Button>
        <Button onClick={onClose}>{t('Cancel')}</Button>
      </div>
    </Dialog>
  );
};

/** Asks before the record at `url` is deleted, then goes back to its `list`. */
export const Remove = ({ name, url, list, onClose, children }) => {
  const navigate = useNavigate();
  const remove = () =>
    HttpService()
      .delete(url)
      .then(() => {
        notify(t('Deleted.'));
        navigate(list);
        refreshAll();
      });
  return (
    <Confirm
      title={t('Delete “{name}”?', { name })}
      ok={t('Delete')}
      bad
      run={remove}
      onClose={onClose}
    >
      {children}
    </Confirm>
  );
};

/** Copies the record at `url` and opens the copy, whose page is under `path`. */
export const CopyRecord = ({ url, path, done }) => {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const copy = () => {
    setBusy(true);
    HttpService()
      .post(`${url}/copy`)
      .then(({ data }) => {
        notify(done);
        navigate(`${path}/${data.id}`, { state: { beside: true } });
        refreshAll();
      })
      .catch(notifyError)
      .finally(() => setBusy(false));
  };
  return (
    <Button busy={busy} onClick={copy}>
      {t('Copy')}
    </Button>
  );
};
