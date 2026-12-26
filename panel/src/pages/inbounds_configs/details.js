import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { inboundRow, nameOf, SECURITIES, TYPES } from 'pages/inbounds/list';
import { useGet } from 'ui/data';
import { CopyRecord, Remove } from 'ui/Dialog';
import { when } from 'ui/format';
import { ltr, t } from 'ui/i18n';
import { Button, Facts, OnOff, Row } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import ConfigForm, { FINGERPRINTS } from './ConfigForm';
import { NETWORKS } from './list';

const Details = ({ config }) => {
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  useTitle(config.remark);
  return (
    <>
      <Record
        title={<bdi>{config.remark}</bdi>}
        sub={<OnOff on={config.enable} />}
        actions={
          <>
            <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
            <CopyRecord
              url={`inbound-configs/${config.id}`}
              path="/inbounds/configs"
              done={t('A copy was made. Change its remark.')}
            />
            <Button kind="del" onClick={() => setOpen('delete')}>
              {t('Delete')}
            </Button>
          </>
        }
        sections={[
          config.inbound && [
            t('Belongs to'),
            <Row key="inbound" {...inboundRow(config.inbound)} />
          ],
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('Address'), ltr(config.address || '—')],
                [t('Port'), ltr(config.port)],
                [t('Domain'), ltr(config.domain)],
                [t('Request host'), ltr(config.host || '—')],
                ['SNI', ltr(config.sni || '—')],
                [t('Path'), ltr(config.path || '—')],
                [t('Type'), nameOf(TYPES, config.type)],
                [t('Network'), nameOf(NETWORKS, config.network)],
                [t('Security'), nameOf(SECURITIES, config.security)],
                [t('Finger print'), nameOf(FINGERPRINTS, config.finger_print)],
                ['ALPN', ltr(config.alpns?.join(', ') || '—')],
                config.pbk && ['PBK', ltr(config.pbk)],
                config.sid && ['SID', ltr(config.sid)],
                config.spx && ['SPX', ltr(config.spx)],
                [t('Develop'), config.develop ? t('Yes') : t('No')],
                [t('Created'), when(config.created_at)],
                [t('Changed'), when(config.modified_at)]
              ]}
            />
          ]
        ]}
      />
      {open === 'edit' && <ConfigForm config={config} onClose={close} />}
      {open === 'delete' && (
        <Remove
          name={config.remark}
          url={`inbound-configs/${config.id}`}
          list="/inbounds/configs"
          onClose={close}
        >
          {t('This cannot be undone.')}
        </Remove>
      )}
    </>
  );
};

const InboundConfig = () => {
  const { id } = useParams();
  // the server reads the number from both places
  const config = useGet(`inbound-configs/${id}`, { inbound_config_id: id });
  return (
    <div className="ui">
      <Loaded state={config} missing={t('This config does not exist')} back="/inbounds/configs">
        {(data) => <Details key={data.id} config={data} />}
      </Loaded>
    </div>
  );
};

export default InboundConfig;
