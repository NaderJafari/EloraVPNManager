import { useState } from 'react';
import HttpService from 'components/httpService';
import { errorText, serverText } from 'ui/errors';
import { t } from 'ui/i18n';
import { Button, notify } from 'ui/kit';

/** Sends the message to the admin's own Telegram. `url` answers `{ ok, error }`. */
export const SendTest = ({ url, body, disabled, onSent, children }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = () => {
    setBusy(true);
    setError('');
    HttpService()
      .post(url, body)
      .then(({ data }) => {
        if (!data.ok) {
          setError(data.error ? serverText(data.error) : t('The test was not sent.'));
          return;
        }
        notify(t('The test was sent to your Telegram.'));
        onSent?.();
      })
      .catch((failed) => setError(errorText(failed)))
      .finally(() => setBusy(false));
  };
  return (
    <>
      <div className="actions">
        <Button busy={busy} disabled={disabled} onClick={send}>
          {t('Send test to me')}
        </Button>
        {children}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
};
