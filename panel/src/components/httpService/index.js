import axios from 'axios';
import { clearSession } from 'ui/i18n';
import { notifyError } from 'ui/kit';
import config from '../../config';

/** Fired when an answer shows that the signed-in admin's rights are not what the panel thinks. */
export const ADMIN_CHANGED = 'elora:admin-changed';

/** Kept over the reload that ends a login, so that the sign-in page can say why. */
export const SESSION_ENDED = 'elora_session_ended';

const RIGHTS_ANSWERS = ['password_change_required', 'Only owners can do this'];

const HttpService = () => {
  var user = localStorage.getItem(`${config.appPrefix}_appData`);
  user = JSON.parse(user);
  const instancs = axios.create({
    baseURL: config?.urlApi,
    headers: {
      'X-Platform': 'APP',
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      Authorization: `Bearer ${user?.value?.token}`
    }
  });
  instancs.interceptors.response.use(
    (response) => {
      return response;
    },
    (error) => {
      // Network failures have no `response`; reading `.status` off it used to throw a TypeError
      // here, so the network toast below never showed.
      // At sign-in a 401 is a wrong password: a reload would erase the message.
      if (error?.response?.status === 401 && error.config?.url !== '/admin/token') {
        clearSession();
        sessionStorage.setItem(SESSION_ENDED, 'yes');
        window.location.reload();
      }
      const { status, data } = error?.response || {};
      if (status === 403 && RIGHTS_ANSWERS.includes(data?.detail))
        window.dispatchEvent(new Event(ADMIN_CHANGED));
      // `quiet` is for a caller that shows the error itself
      if (error.code === 'ERR_NETWORK' && !error.config?.quiet) notifyError(error);

      return Promise.reject(error);
    }
  );
  return instancs;
};

export default HttpService;
