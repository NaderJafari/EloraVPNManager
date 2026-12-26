import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import * as yup from 'yup';
import HttpService, { SESSION_ENDED } from 'components/httpService';
import { PasswordField, TextField } from 'ui/fields';
import Gate, { LanguageSwitch } from 'ui/Gate';
import { language, m, setLanguage, t } from 'ui/i18n';
import { Note } from 'ui/kit';
import { PageForm } from 'ui/Panel';
import { dataForm } from 'utils';
import { latinDigits } from 'utils/latinDigits';
import { saveToken } from 'utils/session';

const schema = yup.object({
  username: yup.string().trim().required(m('Enter your username.')),
  password: yup.string().required(m('Enter your password.'))
});
const EMPTY = { username: '', password: '' };

const signIn = ({ username, password }) =>
  HttpService()
    .post(
      '/admin/token',
      dataForm({
        username: username.trim(),
        password: latinDigits(password),
        grant_type: 'password'
      }),
      { headers: { 'Content-Type': 'multipart/form-data' } }
    )
    .catch((error) => {
      // the same words for all of them: they never tell which of the two is wrong
      if ([400, 401, 404].includes(error?.response?.status))
        error.response = {
          status: 400,
          data: { detail: m('The username or the password is wrong.') }
        };
      throw error;
    });

const Login = () => {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [ended] = useState(() => sessionStorage.getItem(SESSION_ENDED) === 'yes');

  const save = async (values) => {
    const { data } = await signIn(values);
    saveToken(data.access_token);
    sessionStorage.removeItem(SESSION_ENDED);
    // the page that was asked for; the root is nobody's request
    const asked = state?.from?.pathname !== '/' && state?.from;
    navigate(asked || '/start', { replace: true });
  };

  return (
    <Gate>
      <h1>{t('Sign in')}</h1>
      {ended && (
        <Note>{t('Your session ended. Sign in again to return to the page you were on.')}</Note>
      )}
      <PageForm initial={EMPTY} schema={schema} save={save} submit={t('Sign in')}>
        <TextField
          name="username"
          label={t('Username')}
          dir="ltr"
          autoFocus
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
        />
        <PasswordField name="password" label={t('Password')} autoComplete="current-password" />
      </PageForm>
      <LanguageSwitch value={language()} onChange={setLanguage} />
      <p>
        <Link className="link" to="/guide">
          {t('Customer guide')}
        </Link>
      </p>
    </Gate>
  );
};

export default Login;
