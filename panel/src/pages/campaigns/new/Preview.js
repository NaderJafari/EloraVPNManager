import { t } from 'ui/i18n';
import { sanitizeTelegramHtml } from '../telegramHtml';

const SAMPLE_NAME = 'Ali';

// The code goes in first, as on the server: a name never gets searched for placeholders.
export const renderPreview = (message, withName) =>
  message
    .split('{discount_code}')
    .join('SAMPLE-CODE')
    .split('{first_name}')
    .join(withName ? SAMPLE_NAME : '');

/** The message as Telegram shows it, with its buttons under it. */
const Preview = ({ message, photoUrl, rows, withName }) => {
  const html = sanitizeTelegramHtml(renderPreview(message, withName));
  return (
    <>
      <div className="bubble">
        {/^https?:\/\//.test(photoUrl || '') && <img src={photoUrl} alt="" />}
        {html ? (
          <div dir="auto" dangerouslySetInnerHTML={{ __html: html }} />
        ) : (
          <span className="muted">{t('Your message will appear here')}</span>
        )}
      </div>
      {rows
        .filter((row) => row.length > 0)
        .map((row, i) => (
          <div className="bubble-buttons" key={i}>
            {row.map(({ text }, j) => (
              <span key={j} dir="auto">
                {text || '…'}
              </span>
            ))}
          </div>
        ))}
    </>
  );
};

export default Preview;
