import { useCallback, useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { ADMIN_CHANGED } from 'components/httpService';
import useMe from 'hooks/useMe';
import { loadMe, setMe } from 'store/action/me';
import Gate from 'ui/Gate';
import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import ChangePassword from './ChangePassword';

/** Shows the panel only once the server said who is signed in and what they may do. */
const AdminGate = ({ children }) => {
  const dispatch = useDispatch();
  const me = useMe();
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    return dispatch(loadMe()).catch(() => setFailed(true));
  }, [dispatch]);

  useEffect(() => {
    load();
    window.addEventListener(ADMIN_CHANGED, load);
    return () => {
      window.removeEventListener(ADMIN_CHANGED, load);
      dispatch(setMe(null));
    };
  }, [load, dispatch]);

  if (!me) {
    return failed ? (
      <Gate>
        <h1>{t('Your profile did not load')}</h1>
        <p role="alert">{t('Check your connection, then try again.')}</p>
        <Button kind="pri" onClick={load}>
          {t('Try again')}
        </Button>
      </Gate>
    ) : (
      <Gate>
        <div role="status">
          <div className="spinner" />
          <p>{t('Loading your profile')}</p>
        </div>
      </Gate>
    );
  }
  return me.must_change_password ? <ChangePassword /> : children;
};

export default AdminGate;
