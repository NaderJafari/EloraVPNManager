import { ENABLED_TABS } from 'pages/zones/list';
import { when } from 'ui/format';
import { SelectField } from 'ui/fields';
import { ltr, m, t } from 'ui/i18n';
import { OnOff } from 'ui/kit';
import { useZones } from 'ui/pickers';

const ZoneInput = (props) => <SelectField {...props} empty={t('Any')} options={useZones()} />;
const ZoneName = ({ value }) => (
  <bdi>{useZones().find(({ id }) => String(id) === value)?.name || value}</bdi>
);

export const hostRow = (host) => ({
  to: `/hosts/${host.id}`,
  title: <bdi>{host.name}</bdi>,
  right: <OnOff on={host.enable} />,
  sub: ltr(host.domain)
});

export const hostList = {
  path: '/hosts',
  url: 'hosts',
  name: 'hosts',
  title: m('Hosts'),
  sort: '-created',
  sorts: [
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') },
    { id: 'domain', name: m('Domain') },
    { id: 'name', name: m('Name') },
    { id: 'ip', name: m('IP') }
  ],
  tabs: ENABLED_TABS,
  filters: [{ name: 'zone_id', label: m('Zone'), Input: ZoneInput, Shown: ZoneName }],
  size: 1000,
  pick: (host, params) =>
    !params.get('zone_id') || String(host.host_zone_id) === params.get('zone_id'),
  open: ({ id }) => `/hosts/${id}`,
  side: (host) => [
    <bdi key="name">{host.name}</bdi>,
    <OnOff key="on" on={host.enable} />,
    ltr(host.domain)
  ],
  columns: [
    { head: m('Name'), cell: ({ name }) => <bdi>{name}</bdi> },
    { head: m('Domain'), cell: ({ domain }) => ltr(domain) },
    { head: m('IP'), cell: ({ ip }) => ltr(ip) },
    { head: m('Master'), cell: ({ master }) => (master ? t('Yes') : t('No')) },
    { head: m('Zone'), cell: ({ host_zone: zone }) => <bdi>{zone?.name}</bdi> },
    { head: m('Enabled'), cell: ({ enable }) => <OnOff on={enable} /> },
    { head: m('Modified'), cell: (host) => when(host.modified_at) }
  ]
};
