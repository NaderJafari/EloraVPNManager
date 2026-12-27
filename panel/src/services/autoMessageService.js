import HttpService from 'components/httpService';
import api from 'components/httpService/api';

export const saveAutoMessage = (kind, payload) =>
  HttpService().put(`${api.autoMessages}/${kind}`, payload);
