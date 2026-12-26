import { days, gb, id, listed, num, when } from 'ui/format';
import { m, t } from 'ui/i18n';
import { OnOff } from 'ui/kit';

export const sizeOf = (bytes) =>
  bytes ? t('{size} GB', { size: gb(bytes, bytes % 1024 ** 3 ? 1 : 0) }) : t('Unlimited');

export const serviceList = {
  path: '/services',
  url: 'services',
  name: 'services',
  title: m('Services'),
  sort: '-created',
  sorts: [
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') },
    { id: 'price', name: m('Price') },
    { id: 'duration', name: m('Duration') },
    { id: 'data_limit', name: m('Data limit') }
  ],
  tabs: {
    param: 'enable',
    all: -1, // without it the server sends only the enabled ones
    options: [
      { id: '1', name: m('Enabled') },
      { id: '0', name: m('Disabled') }
    ]
  },
  open: ({ id: number }) => `/services/${number}`,
  side: (service) => [
    <bdi key="name">{service.name}</bdi>,
    num(service.price),
    id(service.id),
    <OnOff key="on" on={service.enable} />
  ],
  columns: [
    { head: m('Name'), cell: ({ name }) => <bdi>{name}</bdi> },
    { head: m('Duration'), num: true, cell: ({ duration }) => days(duration) },
    {
      head: m('Zones'),
      cell: ({ host_zones: zones }) => listed(...(zones || []).map(({ name }) => name))
    },
    { head: m('Price (Toman)'), num: true, cell: ({ price }) => num(price) },
    { head: m('Data'), num: true, cell: ({ data_limit: size }) => sizeOf(size) },
    { head: m('Enabled'), cell: ({ enable }) => <OnOff on={enable} /> },
    { head: m('Modified'), cell: (service) => when(service.modified_at) }
  ]
};
