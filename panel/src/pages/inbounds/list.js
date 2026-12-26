import { ENABLED_TABS } from 'pages/zones/list';
import { useGet } from 'ui/data';
import { SelectField } from 'ui/fields';
import { when } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { OnOff, Two } from 'ui/kit';

export const TYPES = [
  { id: 'vless', name: 'VLESS' },
  { id: 'vmess', name: 'VMESS' },
  { id: 'trojan', name: 'Trojan' },
  { id: 'shadowsocks', name: 'Shadowsocks' }
];
export const SECURITIES = [
  { id: 'tls', name: 'TLS' },
  { id: 'reality', name: 'REALITY' },
  { id: 'none', name: m('None') }
];
export const nameOf = (options, value) => {
  const found = options.find(({ id }) => id === value);
  return found ? t(found.name) : value;
};

export const useHosts = () => useGet('hosts').data?.hosts || [];
const HostInput = (props) => <SelectField {...props} empty={t('Any')} options={useHosts()} />;
const HostName = ({ value }) => (
  <bdi>{useHosts().find(({ id }) => String(id) === value)?.name || value}</bdi>
);

export const inboundRow = (inbound) => ({
  to: `/inbounds/${inbound.id}`,
  title: <bdi>{inbound.remark}</bdi>,
  right: <OnOff on={inbound.enable} />,
  sub: t('{type}, port {port}', {
    type: nameOf(TYPES, inbound.type),
    port: String(inbound.port)
  })
});

export const inboundList = {
  path: '/inbounds',
  url: 'inbounds',
  name: 'inbounds',
  title: m('Inbounds'),
  sort: '-created',
  sorts: [
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') },
    { id: 'remark', name: m('Remark') },
    { id: 'address', name: m('Address') },
    { id: 'sni', name: 'SNI' },
    { id: 'request_host', name: m('Request host') }
  ],
  tabs: ENABLED_TABS,
  filters: [{ name: 'host_id', label: m('Host'), Input: HostInput, Shown: HostName }],
  open: ({ id }) => `/inbounds/${id}`,
  side: (inbound) => {
    const { title, right, sub } = inboundRow(inbound);
    return [title, right, sub];
  },
  columns: [
    { head: m('Remark'), cell: ({ remark }) => <bdi>{remark}</bdi> },
    { head: m('Domain'), cell: ({ domain }) => ltr(domain) },
    { head: m('Key'), cell: ({ key }) => ltr(key) },
    {
      head: m('Host'),
      cell: ({ host }) => (
        <Two sub={host && ltr(host.domain)}>
          <bdi>{host?.name}</bdi>
        </Two>
      )
    },
    { head: m('Type'), cell: ({ type }) => nameOf(TYPES, type) },
    { head: m('Enabled'), cell: ({ enable }) => <OnOff on={enable} /> },
    { head: m('Develop'), cell: ({ develop }) => (develop ? t('Yes') : t('No')) },
    { head: m('Modified'), cell: (inbound) => when(inbound.modified_at) }
  ]
};
