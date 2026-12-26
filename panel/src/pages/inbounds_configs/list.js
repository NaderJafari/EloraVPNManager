import { nameOf, TYPES } from 'pages/inbounds/list';
import { ENABLED_TABS } from 'pages/zones/list';
import { useGet } from 'ui/data';
import { SelectField } from 'ui/fields';
import { listed, when } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { OnOff, Two } from 'ui/kit';

export const NETWORKS = [
  { id: 'ws', name: 'Websocket' },
  { id: 'tcp', name: 'TCP' },
  { id: 'grpc', name: 'gRPC' },
  { id: 'kcp', name: 'kcp' },
  { id: 'http', name: 'http' },
  { id: 'httpupgrade', name: 'httpupgrade' },
  { id: 'splithttp', name: 'splithttp' }
];

/** The inbounds with the name of their host, which tells equal remarks apart. */
export const useInbounds = () =>
  (useGet('inbounds').data?.inbounds || []).map(({ id, remark, host }) => ({
    id,
    name: host ? `${host.name} (${remark})` : remark
  }));
const InboundInput = (props) => <SelectField {...props} empty={t('Any')} options={useInbounds()} />;
const InboundName = ({ value }) => (
  <bdi>{useInbounds().find(({ id }) => String(id) === value)?.name || value}</bdi>
);

export const configRow = (config) => ({
  to: `/inbounds/configs/${config.id}`,
  title: <bdi>{config.remark}</bdi>,
  right: <OnOff on={config.enable} />,
  sub: ltr(`${config.address || config.domain}:${config.port}`)
});

export const configList = {
  path: '/inbounds/configs',
  url: 'inbound-configs',
  name: 'inbound_configs',
  title: m('Inbound Configs'),
  sort: '-created',
  sorts: [
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') },
    { id: 'remark', name: m('Remark') },
    { id: 'address', name: m('Address') },
    { id: 'sni', name: 'SNI' },
    { id: 'host', name: m('Request host') }
  ],
  tabs: ENABLED_TABS,
  filters: [{ name: 'inbound_id', label: m('Inbound'), Input: InboundInput, Shown: InboundName }],
  open: ({ id }) => `/inbounds/configs/${id}`,
  side: (config) => {
    const { title, right, sub } = configRow(config);
    return [title, right, sub];
  },
  columns: [
    { head: m('Remark'), cell: ({ remark }) => <bdi>{remark}</bdi> },
    { head: m('Domain'), cell: ({ domain }) => ltr(domain) },
    {
      head: m('Type'),
      cell: ({ type, network, path }) => (
        <Two sub={listed(nameOf(NETWORKS, network), path && ltr(path))}>{nameOf(TYPES, type)}</Two>
      )
    },
    { head: m('Enabled'), cell: ({ enable }) => <OnOff on={enable} /> },
    { head: m('Develop'), cell: ({ develop }) => (develop ? t('Yes') : t('No')) },
    { head: m('Modified'), cell: (config) => when(config.modified_at) }
  ]
};
