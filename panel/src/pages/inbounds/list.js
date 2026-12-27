import { ENABLED_TABS } from 'pages/zones/list';
import { useGet } from 'ui/data';
import { SelectField } from 'ui/fields';
import { listed, num, when } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { Two } from 'ui/kit';
import { kindOf } from './ownFormats';
import { accountsState, inboundState, linkState, SHOWN, State } from './state';

export const useHosts = () => useGet('hosts').data?.hosts || [];
const HostInput = (props) => <SelectField {...props} empty={t('Any')} options={useHosts()} />;
const HostName = ({ value }) => (
  <bdi>{useHosts().find(({ id }) => String(id) === value)?.name || value}</bdi>
);

/** Old rows may have no name. */
export const nameOf = (row) => row?.remark || t('No name');

export const inboundRow = (inbound) => ({
  to: `/inbounds/${inbound.id}`,
  title: <bdi>{nameOf(inbound)}</bdi>,
  right: <State {...accountsState(inbound)} />,
  sub: listed(kindOf(inbound)[0], t('port {port}', { port: String(inbound.port ?? '—') }))
});

const shownLinks = (inbound) => {
  const total = inbound.links.length;
  const shown = inbound.links.filter((link) => linkState(link, inbound).text === SHOWN).length;
  return shown === total ? num(total) : t('{n} of {total} shown', { n: shown, total });
};

export const inboundList = {
  path: '/inbounds',
  url: 'inbounds',
  name: 'inbounds',
  title: m('Inbounds'),
  sort: '-created',
  sorts: [
    { id: 'created', name: m('Created') },
    { id: 'modified', name: m('Modified') },
    { id: 'remark', name: m('Name') }
  ],
  tabs: ENABLED_TABS,
  filters: [{ name: 'host_id', label: m('Host'), Input: HostInput, Shown: HostName }],
  open: ({ id }) => `/inbounds/${id}`,
  side: (inbound) => {
    const { title, right, sub } = inboundRow(inbound);
    return [title, right, sub];
  },
  columns: [
    { head: m('Name'), cell: (inbound) => <bdi>{nameOf(inbound)}</bdi> },
    { head: m('Host'), cell: ({ host }) => <bdi>{host.name}</bdi> },
    {
      head: m('Type'),
      cell: (inbound) => {
        const [type, ...rest] = kindOf(inbound);
        return <Two sub={rest.length > 0 && listed(...rest)}>{type}</Two>;
      }
    },
    { head: m('Port'), cell: ({ port }) => ltr(port ?? '—') },
    { head: m('Accounts'), cell: (inbound) => <State {...accountsState(inbound)} /> },
    { head: m('x-ui state'), cell: (inbound) => <State {...inboundState(inbound)} /> },
    { head: m('Links'), cell: shownLinks },
    { head: m('Modified'), cell: (inbound) => when(inbound.modified_at) }
  ]
};
