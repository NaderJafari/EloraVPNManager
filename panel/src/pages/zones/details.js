import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import HostForm from 'pages/hosts/HostForm';
import { linkName, linkValues } from 'pages/inbounds/Links';
import { nameOf } from 'pages/inbounds/list';
import { accountsState, hostAccounts, linkState, State } from 'pages/inbounds/state';
import { useGet } from 'ui/data';
import { Remove } from 'ui/Dialog';
import { num } from 'ui/format';
import { ltr, t } from 'ui/i18n';
import { Button, OnOff } from 'ui/kit';
import { Loaded } from 'ui/Record';
import { useTitle } from 'ui/title';
import ZoneForm from './ZoneForm';

/** One row for each way into a zone; a host without an inbound or a link still has its row. */
export const waysOf = (zoneId, { hosts, inbounds }) =>
  hosts
    .filter((host) => host.host_zone_id === zoneId)
    .flatMap((host) => {
      const own = inbounds.filter((inbound) => inbound.host_id === host.id);
      if (!own.length) return [{ host }];
      return own.flatMap((inbound) =>
        inbound.links.length
          ? inbound.links.map((link) => ({ host, inbound, link }))
          : [{ host, inbound }]
      );
    });

const stateOf = ({ host, inbound, link }) => {
  if (link) return linkState(link, inbound);
  return inbound ? accountsState(inbound) : hostAccounts(host);
};

const Ways = ({ zoneId, all }) => {
  const ways = waysOf(zoneId, all);
  if (!ways.length) return <p className="muted">{t('No hosts yet.')}</p>;
  return (
    <div className="scroll">
      <table className="table">
        <thead>
          <tr>
            {[t('Host'), t('Inbound'), t('Link'), t('Address'), t('Status')].map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ways.map(({ host, inbound, link }) => (
            <tr key={`${host.id}-${inbound?.id}-${link?.id}`}>
              <td>
                <Link className="link" to={`/hosts/${host.id}`}>
                  <bdi>{host.name}</bdi>
                </Link>
              </td>
              <td data-label={t('Inbound')}>
                {inbound ? (
                  <Link className="link" to={`/inbounds/${inbound.id}`}>
                    <bdi>{nameOf(inbound)}</bdi>
                  </Link>
                ) : (
                  '—'
                )}
              </td>
              <td data-label={t('Link')}>{link ? <bdi>{linkName(link, inbound)}</bdi> : '—'}</td>
              <td className="address" data-label={t('Address')}>
                {ltr(link ? linkValues(link, inbound).address : `${host.domain}:${host.port}`)}
              </td>
              <td data-label={t('Status')}>
                <State {...stateOf({ host, inbound, link })} />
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
  const servers = together([useGet('hosts'), useGet('inbounds')]);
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
      <h2>{t('Hosts, inbounds and links')}</h2>
      <Loaded state={servers}>
        {([{ hosts }, { inbounds }]) => <Ways zoneId={zone.id} all={{ hosts, inbounds }} />}
      </Loaded>
      {open === 'host' && <HostForm host={{ host_zone_id: zone.id }} onClose={close} />}
      {open === 'edit' && <ZoneForm zone={zone} onClose={close} />}
      {open === 'delete' && (
        <Remove name={zone.name} url={`host-zones/${zone.id}`} list="/zones" onClose={close}>
          {t('A zone that still has hosts or accounts is not deleted. This cannot be undone.')}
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
