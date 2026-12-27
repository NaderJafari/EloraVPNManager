import { m } from 'ui/i18n';

const TUNNEL = m(
  'Most VPN apps do not read this link. Customers need the WireGuard or AmneziaWG app, or an app that supports it.'
);
const SHARED = m(
  'Everybody uses the same account. The link starts hidden, and customers get it only after you agree.'
);
const NO_LINKS = m('This type has no customers and no links.');

export const TYPES = [
  { id: 'vless', name: 'VLESS' },
  { id: 'vmess', name: 'VMESS' },
  { id: 'trojan', name: 'Trojan' },
  { id: 'shadowsocks', name: 'Shadowsocks' }
];

/**
 * Types without the network and security of the others, by x-ui's name.
 *
 * Where they have links, both are fixed: `link_defaults` has them, and x-ui's own texts say
 * little. `fields`: what a link may have of its own, besides name, address and port.
 * `shared`: everybody uses the same account. Find them by `protocol`: "http" is a network too.
 */
const OWN_FORMATS = {
  hysteria: { name: 'Hysteria', fields: ['sni', 'finger_print', 'alpns'] },
  tuic: { name: 'TUIC', fields: ['sni', 'alpns'] },
  masque: { name: 'MASQUE', fields: ['sni', 'finger_print', 'alpns', 'path'] },
  mtproto: { name: 'MTProto', fields: [], note: m('Opens in Telegram, not in VPN apps.') },
  wireguard: { name: 'WireGuard', fields: [], note: TUNNEL },
  amneziawg: { name: 'AmneziaWG', fields: [], note: TUNNEL },
  http: { name: 'HTTP', fields: [], note: SHARED, shared: true },
  mixed: { name: 'Mixed', fields: [], note: SHARED, shared: true },
  tunnel: { name: 'Tunnel', fields: [], note: NO_LINKS, noLinks: true },
  tun: { name: 'TUN', fields: [], note: NO_LINKS, noLinks: true }
};

export const typeName = (type) =>
  (OWN_FORMATS[type] ?? TYPES.find(({ id }) => id === type))?.name ?? type;

export const securityName = (security) =>
  security === 'none' ? security : security?.toUpperCase();

/** Type, network and security, as far as they say something. */
export const kindOf = ({ protocol, network, security }) => [
  typeName(protocol),
  ...(OWN_FORMATS[protocol]
    ? []
    : [network, security !== 'none' && securityName(security)].filter(Boolean))
];

/** Whether each customer has an account of their own there. */
export const hasAccounts = (protocol) => {
  const { shared, noLinks } = OWN_FORMATS[protocol] ?? {};
  return !shared && !noLinks;
};

export default OWN_FORMATS;
