import { useCallback, useEffect, useState } from 'react';
import HttpService from 'components/httpService';
import { Dialog } from 'ui/Dialog';
import { errorText, serverText } from 'ui/errors';
import { m, t } from 'ui/i18n';
import { Button, Chip } from 'ui/kit';

const TITLES = {
  address: m('Address'),
  port: m('Port'),
  https: m('HTTPS certificate'),
  sign_in: m('Sign-in'),
  version: m('x-ui version'),
  xray: 'Xray',
  inbounds: m('Inbounds'),
  customer_addresses: m('Customer addresses')
};
const STATUSES = {
  ok: [m('OK'), 'ok'],
  warn: [m('Warning'), 'wait'],
  fail: [m('Failed'), 'no'],
  skipped: [m('Skipped'), '']
};

/** The answer of a check, or `{ error }`; it never rejects. */
export const runCheck = (url, body) =>
  HttpService()
    // the error is shown with the steps
    .post(url, body, { quiet: true })
    .then(({ data }) =>
      Array.isArray(data?.steps) ? data : { error: t('The check could not run. Try again.') }
    )
    .catch((error) => ({ error: errorText(error) }));

export const Steps = ({ loading, steps, error }) => (
  <div role="status">
    {loading && (
      <>
        <p>{t('Connecting…')}</p>
        <div className="waiting-line" />
      </>
    )}
    {error && <p className="bad">{error}</p>}
    {steps && (
      <ul className="steps">
        {steps.map(({ key, status, message }) => (
          <li key={key}>
            <strong>{t(TITLES[key]) || key}</strong>
            <Chip tone={STATUSES[status]?.[1]}>{t(STATUSES[status]?.[0]) || status}</Chip>
            <span className="muted small">{serverText(message)}</span>
          </li>
        ))}
      </ul>
    )}
  </div>
);

/** Tests the saved connection of a host and shows what every step found. */
export const TestDialog = ({ host, onClose }) => {
  const [state, setState] = useState({ loading: true });
  const run = useCallback(() => {
    setState({ loading: true });
    return runCheck(`middleware/hosts/${host.id}/test-connection`).then(setState);
  }, [host.id]);
  useEffect(() => {
    run();
  }, [run]);
  return (
    <Dialog title={t('Test connection')} onClose={onClose}>
      <p>
        <bdi>{host.name}</bdi>
      </p>
      <Steps {...state} />
      <div className="actions">
        <Button kind="pri" busy={state.loading} onClick={run}>
          {t('Test again')}
        </Button>
        <Button onClick={onClose}>{t('Close')}</Button>
      </div>
    </Dialog>
  );
};
