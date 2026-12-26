import { useState } from 'react';
import { useParams } from 'react-router-dom';
import HttpService from 'components/httpService';
import { hostRow } from 'pages/hosts/list';
import { configRow } from 'pages/inbounds_configs/list';
import { useGet } from 'ui/data';
import { Confirm, Remove } from 'ui/Dialog';
import { when } from 'ui/format';
import { ltr, t } from 'ui/i18n';
import { Button, Facts, notify, OnOff, Row } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import InboundForm from './InboundForm';
import { nameOf, SECURITIES, TYPES } from './list';

const Details = ({ inbound }) => {
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const configs = useGet('inbound-configs', { inbound_id: inbound.id });
  useTitle(inbound.remark);

  // the server answers 200 also when x-ui refused it
  const deleteClients = () =>
    HttpService()
      .post(`middleware/inbounds/${inbound.id}/delete-all-clients`)
      .then(({ data }) => {
        if (data?.result === 'ERROR')
          throw Object.assign(new Error(), {
            response: { status: 400, data: { detail: data.message } }
          });
        notify(t('All clients of this inbound are deleted.'));
      });

  return (
    <>
      <Record
        title={<bdi>{inbound.remark}</bdi>}
        sub={<OnOff on={inbound.enable} />}
        actions={
          <>
            <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
            <Button kind="del" onClick={() => setOpen('clients')}>
              {t('Delete clients')}
            </Button>
            <Button kind="del" onClick={() => setOpen('delete')}>
              {t('Delete')}
            </Button>
          </>
        }
        sections={[
          [
            t('Configs'),
            <Loaded key="configs" state={configs}>
              {({ inbound_configs: rows }) =>
                rows.length ? (
                  rows.map((config) => <Row key={config.id} {...configRow(config)} />)
                ) : (
                  <p className="muted">{t('No configs yet.')}</p>
                )
              }
            </Loaded>
          ],
          inbound.host && [t('Belongs to'), <Row key="host" {...hostRow(inbound.host)} />],
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('Key'), ltr(inbound.key)],
                [t('Port'), ltr(inbound.port)],
                [t('Domain'), ltr(inbound.domain)],
                [t('Type'), nameOf(TYPES, inbound.type)],
                [t('Security'), nameOf(SECURITIES, inbound.security)],
                ['Flow', inbound.flow ? ltr(inbound.flow) : t('None')],
                [t('Request host'), ltr(inbound.request_host || '—')],
                ['SNI', ltr(inbound.sni || '—')],
                [t('Address'), ltr(inbound.address || '—')],
                [t('Path'), ltr(inbound.path || '—')],
                [t('Develop'), inbound.develop ? t('Yes') : t('No')],
                [t('Created'), when(inbound.created_at)],
                [t('Changed'), when(inbound.modified_at)]
              ]}
            />
          ]
        ]}
      />
      {open === 'edit' && <InboundForm inbound={inbound} onClose={close} />}
      {open === 'clients' && (
        <Confirm
          title={t('Delete all clients of “{name}”?', { name: inbound.remark })}
          ok={t('Delete all clients')}
          bad
          run={deleteClients}
          onClose={close}
        >
          {t(
            'Removes every client of this inbound from the x-ui server. Customers on it lose their connection until the panel adds them again.'
          )}
        </Confirm>
      )}
      {open === 'delete' && (
        <Remove
          name={inbound.remark}
          url={`inbounds/${inbound.id}`}
          list="/inbounds"
          onClose={close}
        >
          {t('Its configs are deleted too. This cannot be undone.')}
        </Remove>
      )}
    </>
  );
};

const Inbound = () => {
  const inbound = useGet(`inbounds/${useParams().id}`);
  return (
    <div className="ui">
      <Loaded state={inbound} missing={t('This inbound does not exist')} back="/inbounds">
        {(data) => <Details key={data.id} inbound={data} />}
      </Loaded>
    </div>
  );
};

export default Inbound;
