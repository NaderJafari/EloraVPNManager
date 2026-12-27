import { useState } from 'react';
import HttpService from 'components/httpService';
import { refreshAll, useGet } from 'ui/data';
import { Dialog } from 'ui/Dialog';
import { serverText } from 'ui/errors';
import { listed, num } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Button, notify, notifyError } from 'ui/kit';
import { Loaded } from 'ui/Record';

const URL = 'inbound-links/switch';
const MAX = 500; // the server takes no more in one request
const LABELS = {
  remark: m('Name'),
  address: m('Address'),
  port: m('Port'),
  network: m('Network'),
  security: m('Security'),
  sni: 'SNI',
  host: m('Request host'),
  path: m('Path'),
  finger_print: m('Finger print'),
  alpns: 'ALPN',
  pbk: m('Public key'),
  sid: m('Short ID'),
  spx: 'SpiderX'
};

const Sample = ({ label, text }) => (
  <>
    <span className="muted small">{label}</span>
    {text ? <code className="sample">{text}</code> : <p>{t('This link cannot be written.')}</p>}
  </>
);

const Item = ({ link: { name, inbound, old, new: next, problem, kept } }) => (
  <li>
    <strong>
      <bdi>{inbound || t('No name')}</bdi> / <bdi>{name || t('No name')}</bdi>
    </strong>
    {problem ? (
      <p className="bad">
        {t('Stays as it is.')} {serverText(problem)}
      </p>
    ) : (
      <>
        <Sample label={t('Now')} text={old} />
        <Sample label={t('After')} text={next} />
        <p className="muted small">
          {Object.keys(kept).length
            ? t('Stays as the link’s own value: {values}', {
                values: listed(
                  ...Object.entries(kept).map(
                    ([field, value]) => `${t(LABELS[field]) || field} ${value}`
                  )
                )
              })
            : t('Every value comes from x-ui.')}
        </p>
      </>
    )}
  </li>
);

/**
 * Shows how links with fixed values change when they follow x-ui, then switches them.
 * `params`: `{ link_id }` or `{ host_id }`.
 */
const SwitchLinks = ({ params, onClose }) => {
  const [busy, setBusy] = useState(false);
  const state = useGet(URL, params);
  const ready = (state.data?.links ?? []).filter(({ problem }) => !problem).slice(0, MAX);

  const run = () => {
    setBusy(true);
    HttpService()
      .post(URL, { links: ready.map(({ id, new: next }) => ({ id, new: next })) })
      .then(({ data }) => {
        notify(t('Links switched to x-ui: {n}', { n: num(data.switched) }));
        onClose();
        refreshAll();
      })
      .catch((error) => {
        notifyError(error);
        setBusy(false);
        // the links shown here are no longer right
        if (error?.response?.status === 409) state.reload();
      });
  };

  return (
    <Dialog wide title={t('Switch links to x-ui')} onClose={busy ? undefined : onClose}>
      <Loaded state={state}>
        {({ links }) =>
          links.length ? (
            <>
              <p>
                {t(
                  'Customers get the new link the next time their app updates the subscription. Compare the samples first: this cannot be undone.'
                )}
              </p>
              <ul className="links">
                {links.map((link) => (
                  <Item key={link.id} link={link} />
                ))}
              </ul>
            </>
          ) : (
            <p>{t('Every link follows x-ui already.')}</p>
          )
        }
      </Loaded>
      <div className="actions">
        {ready.length > 0 && (
          <Button kind="pri" busy={busy} disabled={state.loading} onClick={run}>
            {t('Switch links: {n}', { n: num(ready.length) })}
          </Button>
        )}
        <Button disabled={busy} onClick={onClose}>
          {ready.length ? t('Cancel') : t('Close')}
        </Button>
      </div>
    </Dialog>
  );
};

export default SwitchLinks;
