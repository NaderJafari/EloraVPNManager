import { Link } from 'react-router-dom';
import { PasswordField, SelectField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { Note } from 'ui/kit';
import { serviceName, useServices } from 'ui/pickers';
import SettingsForm from './SettingsForm';

const POST = 'https://t.me/elora/21';
// [setting, label, example]
const HELP_POSTS = [
  ['IPHONE_HELP_POST_URL', m('Help post for iPhone')],
  ['ANDROID_HELP_POST_URL', m('Help post for Android')],
  ['WINDOWS_HELP_POST_URL', m('Help post for Windows')],
  ['MAC_HELP_POST_URL', m('Help post for Mac')]
];
const NAMES = [
  'TELEGRAM_API_TOKEN',
  'TELEGRAM_PAYMENT_API_TOKEN',
  'TELEGRAM_ADMIN_USER_NAME',
  'BOT_USER_NAME',
  'TELEGRAM_CHANNEL',
  'TELEGRAM_CHANNEL_URL',
  ...HELP_POSTS.map(([name]) => name),
  'CUSTOMER_GUIDE_URL',
  'TEST_SERVICE_ID',
  'AUTO_RENEW_ENABLED'
];

const Telegram = ({ settings }) => {
  const services = useServices();
  const chosen = Number(settings.TEST_SERVICE_ID) || 0;
  const known = !chosen || services.some(({ id }) => id === chosen);
  return (
    <SettingsForm settings={settings} names={NAMES}>
      <PasswordField
        name="TELEGRAM_API_TOKEN"
        label={t('Bot token')}
        autoComplete="new-password"
        hint={t('BotFather in Telegram gives it to you')}
      />
      <PasswordField
        name="TELEGRAM_PAYMENT_API_TOKEN"
        label={t('Payment bot token')}
        autoComplete="new-password"
        hint={t('The bot that sends payment receipts to admins. BotFather gives this one too.')}
      />
      <TextField
        name="BOT_USER_NAME"
        label={t('Username of the bot')}
        dir="ltr"
        hint={t('Invite links are made with it')}
      />
      <TextField
        name="TELEGRAM_ADMIN_USER_NAME"
        label={t('Username of the support admin')}
        dir="ltr"
        hint={t('Customers see it in the help and support links of the bot')}
      />
      <Note>
        {t('Admins link their own Telegram in My profile.')}{' '}
        <Link className="link" to="/profile?tab=telegram">
          {t('Open My profile')}
        </Link>
      </Note>
      <h2>{t('Channel')}</h2>
      <TextField name="TELEGRAM_CHANNEL" label={t('Channel')} dir="ltr" />
      <TextField
        name="TELEGRAM_CHANNEL_URL"
        label={t('Channel address')}
        dir="ltr"
        placeholder="https://t.me/elora"
      />
      <h2>{t('Help for customers')}</h2>
      {HELP_POSTS.map(([name, label]) => (
        <TextField key={name} name={name} label={t(label)} dir="ltr" placeholder={POST} />
      ))}
      <TextField
        name="CUSTOMER_GUIDE_URL"
        label={t('Address of the customer guide')}
        dir="ltr"
        placeholder="https://panel.example.com/guide"
        hint={t(
          'Must start with https://. Customers see this domain. Leave it empty for no button in the bot.'
        )}
      />
      <SelectField
        name="TEST_SERVICE_ID"
        label={t('Test service')}
        options={[
          { id: 0, name: t('None') },
          // a deleted service, or one that is still loading, must not look like “None”
          ...(known ? [] : [{ id: chosen, name: `#${chosen}` }]),
          ...services.map((service) => ({ id: service.id, name: serviceName(service) }))
        ]}
        hint={t('Customers get this service when they ask for a test')}
      />
      <SelectField
        name="AUTO_RENEW_ENABLED"
        label={t('Automatic renewal')}
        options={[
          { id: 0, name: t('Off') },
          { id: 1, name: t('On') }
        ]}
        hint={t(
          'Customers can let the bot buy their next package from their balance. This one works at once, without a restart.'
        )}
      />
    </SettingsForm>
  );
};

export default Telegram;
