/** Types with a link format of their own, by x-ui's name; OWN_FORMATS in the server.
 *
 * Network and security are fixed there: `link_defaults` has them, and x-ui's own texts say
 * little. `fields`: what a link may have of its own, besides name, address and port. */
const OWN_FORMATS = {
  hysteria: { name: 'Hysteria', fields: ['sni', 'finger_print', 'alpns'] },
  tuic: { name: 'TUIC', fields: ['sni', 'alpns'] },
  masque: { name: 'MASQUE', fields: ['sni', 'finger_print', 'alpns', 'path'] },
  mtproto: { name: 'MTProto', fields: [] }
};

export default OWN_FORMATS;
