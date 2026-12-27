import { useState } from 'react';
import { useParams } from 'react-router-dom';
import HttpService from 'components/httpService';
import { hostRow } from 'pages/hosts/list';
import { refreshAll, useGet } from 'ui/data';
import { Confirm, Remove } from 'ui/Dialog';
import { refusal } from 'ui/errors';
import { listed, num, when } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { Button, Facts, notify, Row } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import InboundForm from './InboundForm';
import Links from './Links';
import { nameOf } from './list';
import { kindOf } from './ownFormats';
import { accountsState, inboundState, MAY_WORK, State } from './state';

const Details = ({ inbound }) => {
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const accounts = accountsState(inbound);
  const name = nameOf(inbound);
  const links = inbound.links.length;
  useTitle(name);

  // the server answers 200 also when x-ui refused it
  const deleteClients = () =>
    HttpService()
      .post(`middleware/inbounds/${inbound.id}/delete-all-clients`)
      .then(({ data }) => {
        if (data?.result !== 'SUCCESS')
          throw refusal(data?.message || m('The clients could not be deleted.'));
        notify(t('All clients of this inbound are deleted.'));
        refreshAll();
      });

  return (
    <>
      <Record
        wide
        title={<bdi>{name}</bdi>}
        sub={<State {...accounts} />}
        body={
          <Facts
            rows={[
              [t('x-ui state'), <State key="state" {...inboundState(inbound)} />],
              [t('Type'), listed(...kindOf(inbound))]
            ]}
          />
        }
        actions={
          <>
            <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
            <Button kind="del" onClick={() => setOpen('clients')}>
              {t('Delete clients')}
            </Button>
            {accounts.text === MAY_WORK && (
              <Button kind="del" onClick={() => setOpen('off')}>
                {t('Turn off on the server')}
              </Button>
            )}
            <Button kind="del" onClick={() => setOpen('delete')}>
              {t('Delete')}
            </Button>
          </>
        }
        extra={
          <>
            <h2>{t('Links')}</h2>
            <Links inbound={inbound} />
          </>
        }
        sections={[
          [t('Belongs to'), <Row key="host" {...hostRow(inbound.host)} />],
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('x-ui id'), ltr(inbound.key)],
                [t('Port'), ltr(inbound.port ?? '—')],
                ['Flow', inbound.flow ? ltr(inbound.flow) : t('None')],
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
          title={t('Delete all clients of “{name}”?', { name })}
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
      {open === 'off' && (
        <Confirm
          title={t('Turn off the accounts of “{name}” on the server?', { name })}
          ok={t('Turn off')}
          bad
          run={() =>
            HttpService()
              .post(`middleware/inbounds/${inbound.id}/turn-off-accounts`)
              .then(refreshAll)
          }
          onClose={close}
        >
          {t('Connections with them stop working.')}
        </Confirm>
      )}
      {open === 'delete' && (
        <Remove name={name} url={`inbounds/${inbound.id}`} list="/inbounds" onClose={close}>
          {links > 0 &&
            `${t('Links that are deleted too: {n}. Customers no longer get them.', {
              n: num(links)
            })} `}
          {t('The accounts of Elora on it are deleted on the server. This cannot be undone.')}
        </Remove>
      )}
    </>
  );
};

const Inbound = () => {
  // turning accounts off goes on after the answer
  const inbound = useGet(`inbounds/${useParams().id}`, undefined, { every: 15000 });
  return (
    <div className="ui">
      <Loaded state={inbound} missing={t('This inbound does not exist')} back="/inbounds">
        {(data) => <Details key={data.id} inbound={data} />}
      </Loaded>
    </div>
  );
};

export default Inbound;
