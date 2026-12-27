import HttpService from 'components/httpService';
import api from 'components/httpService/api';

const data = (response) => response.data;

export const getActivity = (params) => HttpService().get(api.activity, { params }).then(data);

export const saveActivitySettings = (values) =>
  HttpService().put(api.activitySettings, values).then(data);
