import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import HostForm from 'pages/hosts/HostForm';
import { useGet } from 'ui/data';
import { Remove } from 'ui/Dialog';
import { num } from 'ui/format';
import { ltr, t } from 'ui/i18n';
import { Button, OnOff } from 'ui/kit';
import { Loaded } from 'ui/Record';
import { useTitle } from 'ui/title';
import ZoneForm from './ZoneForm';

/** One row for each way into a zone; a host without an inbound or a config still has its row. */
export const waysOf = (zoneId, { hosts, inbounds, configs }) =>
  hosts
    .filter((host) => host.host_zone_id === zoneId)
    .flatMap((host) => {
      const own = inbounds.filter((inbound) => inbound.host_id === host.id);
      if (!own.length) return [{ host }];
      return own.flatMap((inbound) => {
        const its = configs.filter((config) => config.inbound_id === inbound.id);
        return its.length ? its.map((config) => ({ host, inbound, config })) : [{ host, inbound }];
      });
    });

const Ways = ({ zoneId, all }) => {
  const ways = waysOf(zoneId, all);
  if (!ways.length) return <p className="muted">{t('No hosts yet.')}</p>;
  return (
    <div className="scroll">
      <table className="table">
        <thead>
          <tr>
            {[t('Host'), t('Inbound'), t('Config'), t('Address'), t('Status')].map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ways.map(({ host, inbound, config }) => (
            <tr key={`${host.id}-${inbound?.id}-${config?.id}`}>
              <td>
                <Link className="link" to={`/hosts/${host.id}`}>
                  <bdi>{host.name}</bdi>
                </Link>
              </td>
              <td data-label={t('Inbound')}>
                {inbound ? (
                  <Link className="link" to={`/inbounds/${inbound.id}`}>
                    <bdi>{inbound.remark}</bdi>
                  </Link>
                ) : (
                  '—'
                )}
              </td>
              <td data-label={t('Config')}>
                {config ? (
                  <Link className="link" to={`/inbounds/configs/${config.id}`}>
                    <bdi>{config.remark}</bdi>
                  </Link>
                ) : (
                  '—'
                )}
              </td>
              <td data-label={t('Address')}>
                {config
                  ? ltr(`${config.address || config.domain}:${config.port}`)
                  : ltr(`${host.domain}:${host.port}`)}
              </td>
              <td data-label={t('Status')}>
                <OnOff on={(config || inbound || host).enable} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/** The answers of several `useGet` as one state for `Loaded`. */
const together = (states) => ({
  data: states.every(({ data }) => data) && states.map(({ data }) => data),
  failed: states.some(({ failed }) => failed),
  reload: () => states.forEach(({ reload }) => reload())
});

const Details = ({ zone }) => {
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const servers = together([useGet('hosts'), useGet('inbounds'), useGet('inbound-configs')]);
  useTitle(zone.name);
  return (
    <>
      <div className="top">
        <div>
          <h1>
            <bdi>{zone.name}</bdi>
          </h1>
          <OnOff on={zone.enable} />
        </div>
        <div className="actions">
          <Button kind="pri" onClick={() => setOpen('host')}>
            {t('Add a host')}
          </Button>
          <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
          <Button kind="del" onClick={() => setOpen('delete')}>
            {t('Delete')}
          </Button>
        </div>
      </div>
      {zone.description && (
        <p>
          <bdi>{zone.description}</bdi>
        </p>
      )}
      <p className="muted">{t('At most {n} accounts', { n: num(zone.max_account) })}</p>
      <h2>{t('Hosts, inbounds and configs')}</h2>
      <Loaded state={servers}>
        {([{ hosts }, { inbounds }, { inbound_configs: configs }]) => (
          <Ways zoneId={zone.id} all={{ hosts, inbounds, configs }} />
        )}
      </Loaded>
      {open === 'host' && <HostForm zoneId={zone.id} onClose={close} />}
      {open === 'edit' && <ZoneForm zone={zone} onClose={close} />}
      {open === 'delete' && (
        <Remove name={zone.name} url={`host-zones/${zone.id}`} list="/zones" onClose={close}>
          {t('Its hosts, inbounds and configs are deleted too. This cannot be undone.')}
        </Remove>
      )}
    </>
  );
};

const Zone = () => {
  const { id } = useParams();
  // the server has no address for one zone
  const { data, ...state } = useGet('host-zones');
  const zone = data?.host_zones.find((one) => String(one.id) === id);
  return (
    <div className="ui">
      <Loaded
        state={{ ...state, data: zone, missing: Boolean(data) && !zone }}
        missing={t('This zone does not exist')}
        back="/zones"
      >
        {(found) => <Details key={found.id} zone={found} />}
      </Loaded>
    </div>
  );
};

export default Zone;
