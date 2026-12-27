import * as yup from 'yup';
import { PasswordField } from './fields';
import { when } from './format';
import { m, t } from './i18n';
import { Button, copyText, Note } from './kit';
import { FormPanel } from './Panel';

const schema = yup.object({ password: yup.string().required(m('Enter your password')) });

/** Asks for the signed-in admin's own password; `run(password)` returns a promise. */
export const AskPassword = ({ title, note, submit, run, onClose }) => (
  <FormPanel
    title={title}
    note={note}
    initial={{ password: '' }}
    schema={schema}
    save={({ password }) => run(password)}
    submit={submit}
    onClose={onClose}
  >
    <PasswordField name="password" label={t('Your password')} autoComplete="current-password" />
  </FormPanel>
);

/** A value the server shows only once. */
export const Secret = ({ value, children }) => (
  <>
    <code className="once">{value}</code>
    <Button onClick={() => copyText(value, t('Copied.'))}>{t('Copy')}</Button>
    <Note>{children}</Note>
  </>
);

/** A new link, for the admin who opens it in Telegram. */
export const TelegramLink = ({ link, paymentBotUrl }) => (
  <>
    <Secret value={link.url}>
      {t(
        'The link works once, until {time}. Whoever opens it gets the rights of this admin in the bot.',
        { time: when(link.expires_at) }
      )}
    </Secret>
    <p>
      <a className="link" href={link.url} target="_blank" rel="noopener noreferrer">
        {t('Open in Telegram')}
      </a>
    </p>
    {paymentBotUrl && (
      <p className="muted">
        {t('Payment receipts come from another bot. Open it too and press Start.')}{' '}
        <a className="link" href={paymentBotUrl} target="_blank" rel="noopener noreferrer">
          {t('Open the payment bot')}
        </a>
      </p>
    )}
  </>
);
