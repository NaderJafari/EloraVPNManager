import { num, when } from 'ui/format';
import { m } from 'ui/i18n';
import { OnOff } from 'ui/kit';

// every list of the servers has these
export const ENABLED_TABS = {
  param: 'enable',
  all: -1,
  options: [
    { id: '1', name: m('Enabled') },
    { id: '0', name: m('Disabled') }
  ]
};

export const zoneList = {
  path: '/zones',
  url: 'host-zones',
  name: 'host_zones',
  title: m('Zones'),
  sort: '-created',
  sorts: [
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') },
    { id: 'name', name: m('Name') }
  ],
  tabs: ENABLED_TABS,
  open: ({ id }) => `/zones/${id}`,
  side: (zone) => [
    <bdi key="name">{zone.name}</bdi>,
    num(zone.max_account),
    <bdi key="note">{zone.description}</bdi>,
    <OnOff key="on" on={zone.enable} />
  ],
  columns: [
    { head: m('Name'), cell: ({ name }) => <bdi>{name}</bdi> },
    { head: m('Max accounts'), num: true, cell: (zone) => num(zone.max_account) },
    { head: m('Enabled'), cell: ({ enable }) => <OnOff on={enable} /> },
    { head: m('Description'), cell: ({ description }) => <bdi>{description}</bdi> },
    { head: m('Modified'), cell: (zone) => when(zone.modified_at) }
  ]
};
