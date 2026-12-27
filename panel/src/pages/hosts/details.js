import { useState } from 'react';
import { useParams } from 'react-router-dom';
import HttpService from 'components/httpService';
import { inboundRow } from 'pages/inbounds/list';
import { Contact, hostAccounts, MAY_WORK, State } from 'pages/inbounds/state';
import SwitchLinks from 'pages/inbounds/SwitchLinks';
import { refreshAll, useGet } from 'ui/data';
import { Confirm, Remove } from 'ui/Dialog';
import { refusal } from 'ui/errors';
import { when } from 'ui/format';
import { ltr, t } from 'ui/i18n';
import { Button, Facts, notify, notifyError, Row } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import { TestDialog } from './Check';
import HostForm from './HostForm';

// the panels as their projects write them
const TYPES = { 'X-UI-MHSANAEI': '3x-ui (MHSanaei)', 'X-UI-FRANZKAFKAYU': 'x-ui (FranzKafkaYu)' };

const Details = ({ host }) => {
  const [open, setOpen] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const close = () => setOpen(null);
  const inbounds = useGet('inbounds', { host_id: host.id });
  const accounts = hostAccounts(host);
  useTitle(host.name);

  const send = (action) =>
    HttpService()
      .post(`middleware/hosts/${host.id}/${action}`)
      .then(({ data }) => {
        refreshAll();
        return data;
      });

  const refresh = () => {
    setRefreshing(true); // an unreachable host takes seconds to fail
    send('refresh')
      .then(({ last_error: error }) => {
        if (error) throw refusal(error);
        notify(t('Read again from x-ui.'));
      })
      .catch(notifyError)
      .finally(() => setRefreshing(false));
  };

  return (
    <>
      <Record
        wide
        title={<bdi>{host.name}</bdi>}
        sub={<State {...accounts} />}
        actions={
          <>
            <Button kind="pri" onClick={() => setOpen('test')}>
              {t('Test connection')}
            </Button>
            <Button busy={refreshing} onClick={refresh}>
              {t('Read from x-ui')}
            </Button>
            <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
            <Button onClick={() => setOpen('copy')}>{t('Copy')}</Button>
            <Button onClick={() => setOpen('switch')}>{t('Switch links to x-ui')}</Button>
            {accounts.text === MAY_WORK && (
              <Button kind="del" onClick={() => setOpen('off')}>
                {t('Turn off on the server')}
              </Button>
            )}
            {host.accounts_off === 'pending' && (
              <Button kind="del" onClick={() => setOpen('stop')}>
                {t('Stop trying')}
              </Button>
            )}
            <Button kind="del" onClick={() => setOpen('delete')}>
              {t('Delete')}
            </Button>
          </>
        }
        extra={
          <>
            <h2>{t('Inbounds')}</h2>
            <Loaded state={inbounds}>
              {({ inbounds: rows }) =>
                rows.length ? (
                  rows.map((inbound) => <Row key={inbound.id} {...inboundRow(inbound)} />)
                ) : (
                  <p className="muted">{t('No inbounds yet. Press Edit, then Connect.')}</p>
                )
              }
            </Loaded>
          </>
        }
        sections={[
          [
            t('Belongs to'),
            <Row
              key="zone"
              to={`/zones/${host.host_zone_id}`}
              title={<bdi>{host.host_zone?.name}</bdi>}
              sub={t('Zone')}
            />
          ],
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('Last contact'), <Contact key="contact" host={host} />],
                [t('Panel address'), ltr(host.domain || '—')],
                [t('Port'), ltr(host.port ?? '—')],
                ['HTTPS', host.master ? t('Yes') : t('No')],
                [t('Panel path'), ltr(host.api_path || '—')],
                [t('Address for customer links'), ltr(host.link_address || host.domain || '—')],
                [t('IP'), ltr(host.ip || '—')],
                [t('Type'), ltr(TYPES[host.type] ?? host.type)],
                [t('Username'), ltr(host.username || '—')],
                [t('Password or token'), host.has_password ? t('Saved') : t('Not saved')],
                [t('Created'), when(host.created_at)],
                [t('Changed'), when(host.modified_at)]
              ]}
            />
          ]
        ]}
      />
      {open === 'test' && <TestDialog host={host} onClose={close} />}
      {open === 'edit' && <HostForm key="edit" host={host} onClose={close} />}
      {open === 'copy' && (
        // the form takes the settings and the inbounds of this host for a new one
        <HostForm key="copy" host={{ ...host, id: undefined, copy_of: host.id }} onClose={close} />
      )}
      {open === 'switch' && <SwitchLinks params={{ host_id: host.id }} onClose={close} />}
      {open === 'off' && (
        <Confirm
          title={t('Turn off the accounts of “{name}” on the server?', { name: host.name })}
          ok={t('Turn off')}
          bad
          run={() => send('turn-off-accounts')}
          onClose={close}
        >
          {t('Connections with them stop working.')}
        </Confirm>
      )}
      {open === 'stop' && (
        <Confirm
          title={t('Stop trying to turn off the accounts on “{name}”?', { name: host.name })}
          ok={t('Stop trying')}
          bad
          run={() => send('stop-turning-off')}
          onClose={close}
        >
          {t('Its accounts may still work on the server.')}
        </Confirm>
      )}
      {open === 'delete' && (
        <Remove name={host.name} url={`hosts/${host.id}`} list="/hosts" onClose={close}>
          {t(
            'Its inbounds and their links are deleted too. The accounts of Elora on them are deleted on the server. This cannot be undone.'
          )}
        </Remove>
      )}
    </>
  );
};

const Host = () => {
  // turning accounts off goes on after the answer
  const host = useGet(`hosts/${useParams().id}`, undefined, { every: 15000 });
  return (
    <div className="ui">
      <Loaded state={host} missing={t('This host does not exist')} back="/hosts">
        {(data) => <Details key={data.id} host={data} />}
      </Loaded>
    </div>
  );
};

export default Host;
