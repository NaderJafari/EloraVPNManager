import HttpService from 'components/httpService';
import api from 'components/httpService/api';

export const saveOffer = (id, payload) =>
  id
    ? HttpService().put(`${api.discounts}/${id}`, payload)
    : HttpService().post(api.discounts, payload);
