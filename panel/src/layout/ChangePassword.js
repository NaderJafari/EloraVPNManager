import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import PasswordForm from 'pages/profile/PasswordForm';
import { loadMe } from 'store/action/me';
import Gate from 'ui/Gate';
import { clearSession, t } from 'ui/i18n';
import { Button } from 'ui/kit';

/** All an admin with a temporary password can see. */
const ChangePassword = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const logout = () => {
    clearSession();
    navigate('/login');
  };

  return (
    <Gate>
      <h1>{t('Choose a new password')}</h1>
      <p>{t('The password you signed in with is temporary. Change it to open the panel.')}</p>
      <PasswordForm onDone={() => dispatch(loadMe())} />
      <Button onClick={logout}>{t('Log out')}</Button>
    </Gate>
  );
};

export default ChangePassword;
