import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import HttpService from 'components/httpService';
import { inboundRow } from 'pages/inbounds/list';
import { useGet } from 'ui/data';
import { CopyRecord, Dialog, Remove } from 'ui/Dialog';
import { errorText } from 'ui/errors';
import { when } from 'ui/format';
import { ltr, t } from 'ui/i18n';
import { Button, Facts, OnOff, Row } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import HostForm from './HostForm';

/** Signs in to the x-ui server and shows what it answered. */
const TestDialog = ({ host, onClose }) => {
  const [answer, setAnswer] = useState(null);
  useEffect(() => {
    HttpService()
      .post(`middleware/hosts/${host.id}/test-connection`)
      .then(({ data }) => setAnswer(data))
      .catch((error) => setAnswer({ message: errorText(error) }));
  }, [host.id]);
  const isOk = answer?.result === 'OK';
  return (
    <Dialog title={t('Test connection')} onClose={onClose}>
      <div role="status">
        {!answer && <p>{t('Connecting to {name}…', { name: host.name })}</p>}
        {isOk && <p>{t('The panel signed in to {name}.', { name: host.name })}</p>}
        {answer && !isOk && (
          <>
            <p className="bad">
              {t('No connection to {name}. Check the domain, the port and the API path.', {
                name: host.name
              })}
            </p>
            <p>
              <bdi>{answer.message}</bdi>
            </p>
            {answer.error_type && <p className="muted small">{ltr(answer.error_type)}</p>}
          </>
        )}
      </div>
      <div className="actions">
        <Button onClick={onClose}>{t('Close')}</Button>
      </div>
    </Dialog>
  );
};

const Details = ({ host }) => {
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const inbounds = useGet('inbounds', { host_id: host.id });
  useTitle(host.name);
  return (
    <>
      <Record
        title={<bdi>{host.name}</bdi>}
        sub={<OnOff on={host.enable} />}
        actions={
          <>
            <Button kind="pri" onClick={() => setOpen('test')}>
              {t('Test connection')}
            </Button>
            <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
            <CopyRecord
              url={`hosts/${host.id}`}
              path="/hosts"
              done={t('A copy was made. Change its name and domain.')}
            />
            <Button kind="del" onClick={() => setOpen('delete')}>
              {t('Delete')}
            </Button>
          </>
        }
        sections={[
          [
            t('Inbounds'),
            <Loaded key="inbounds" state={inbounds}>
              {({ inbounds: rows }) =>
                rows.length ? (
                  rows.map((inbound) => <Row key={inbound.id} {...inboundRow(inbound)} />)
                ) : (
                  <p className="muted">{t('No inbounds yet.')}</p>
                )
              }
            </Loaded>
          ],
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
                [t('Domain'), ltr(host.domain)],
                [t('Port'), ltr(host.port)],
                [t('IP'), ltr(host.ip)],
                [t('Type'), ltr(host.type)],
                [t('Username'), ltr(host.username || '—')],
                [t('API path'), ltr(host.api_path || '—')],
                [t('Master'), host.master ? t('Yes') : t('No')],
                [t('Created'), when(host.created_at)],
                [t('Changed'), when(host.modified_at)]
              ]}
            />
          ]
        ]}
      />
      {open === 'test' && <TestDialog host={host} onClose={close} />}
      {open === 'edit' && <HostForm host={host} onClose={close} />}
      {open === 'delete' && (
        <Remove name={host.name} url={`hosts/${host.id}`} list="/hosts" onClose={close}>
          {t('Its inbounds and configs are deleted too. This cannot be undone.')}
        </Remove>
      )}
    </>
  );
};

const Host = () => {
  const host = useGet(`hosts/${useParams().id}`);
  return (
    <div className="ui">
      <Loaded state={host} missing={t('This host does not exist')} back="/hosts">
        {(data) => <Details key={data.id} host={data} />}
      </Loaded>
    </div>
  );
};

export default Host;
