import { Link } from 'react-router-dom';
import { t } from 'ui/i18n';

const NotFound = () => (
  <div className="ui state">
    <h1>{t('Page not found')}</h1>
    <p>{t('Check the address, or search for what you need.')}</p>
    <Link className="link" to="/start">
      {t('Go to your first page')}
    </Link>
  </div>
);

export default NotFound;
