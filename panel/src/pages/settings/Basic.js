import * as yup from 'yup';
import { TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { Note } from 'ui/kit';
import SettingsForm from './SettingsForm';

const isAddress = (value) =>
  /^(\d{1,3}\.){3}\d{1,3}$/.test(value) ||
  /^([0-9a-f]{0,4}:){1,7}[0-9a-f]{0,4}$/i.test(value) ||
  value === '::';

const links = yup.object({
  SUBSCRIPTION_BASE_URL: yup
    .string()
    .required(m('Enter the subscription address.'))
    .url(m('This is not a web address.'))
    .matches(/\/api\/sub$/, m('It must end with /api/sub.'))
});

const PORT = m('Enter a port from 1 to 65535.');
const all = links.shape({
  UVICORN_HOST: yup
    .string()
    .required(m('Enter an IP address.'))
    .test('address', m('This is not an IP address.'), (value) => !value || isAddress(value)),
  UVICORN_PORT: yup
    .number()
    .typeError(PORT)
    .required(PORT)
    .integer(PORT)
    .min(1, PORT)
    .max(65535, PORT)
    .notOneOf([80, 443], m('80 and 443 need more rights than the panel has.'))
});

const LINKS = ['CUSTOM_BASE_URL', 'SUBSCRIPTION_BASE_URL'];
const ALL = ['UVICORN_HOST', 'UVICORN_PORT', ...LINKS];

const Basic = ({ settings, inDocker }) => (
  <SettingsForm settings={settings} names={inDocker ? LINKS : ALL} schema={inDocker ? links : all}>
    {inDocker ? (
      <Note>{t('Docker manages the port and the address.')}</Note>
    ) : (
      <>
        <TextField
          name="UVICORN_HOST"
          label={t('Address the server listens on')}
          dir="ltr"
          required
          hint={t(
            'An IP address. 0.0.0.0 is every IPv4 address, :: every IPv6 address, 127.0.0.1 only this computer.'
          )}
        />
        <TextField
          name="UVICORN_PORT"
          label={t('Port')}
          dir="ltr"
          inputMode="numeric"
          required
          hint={t('Usually 8080, or another one from 8000 to 8999. No other program may use it.')}
        />
      </>
    )}
    <TextField
      name="CUSTOM_BASE_URL"
      label={t('Panel address')}
      dir="ltr"
      hint={t(
        'Only needed behind your own proxy: it replaces the address that is found by itself. Example: https://panel.example.com'
      )}
    />
    <TextField
      name="SUBSCRIPTION_BASE_URL"
      label={t('Subscription address')}
      dir="ltr"
      required
      hint={t(
        'The VPN apps of customers read their settings here. It must be open to everyone, use https with a certificate for this domain, and end with /api/sub. Example: https://vpn.example.com/api/sub'
      )}
    />
  </SettingsForm>
);

export default Basic;
