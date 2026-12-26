import HttpService from 'components/httpService';
import api from 'components/httpService/api';

export const saveReferralSettings = (values) => {
  return new Promise((res, rej) => {
    HttpService()
      .put(api.referralSettings, values)
      .then(({ data }) => {
        res(data);
      })
      .catch((err) => rej(err));
  });
};
