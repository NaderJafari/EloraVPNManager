import { Link, Outlet } from 'react-router-dom';
import useMe from 'hooks/useMe';
import { t } from 'ui/i18n';

/** The server refuses these pages' data to an admin anyway; this says so without asking it. */
const OwnerRoute = () =>
  useMe()?.role === 'owner' ? (
    <Outlet />
  ) : (
    <div className="ui state">
      <h1>{t('Only owners can open this page')}</h1>
      <Link className="link" to="/start">
        {t('Go to your first page')}
      </Link>
    </div>
  );

export default OwnerRoute;
