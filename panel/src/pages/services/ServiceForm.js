import * as yup from 'yup';
import HttpService from 'components/httpService';
import { refreshAll } from 'ui/data';
import { CheckField, ManyField, NumberField, TextField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { notify } from 'ui/kit';
import { FormPanel } from 'ui/Panel';
import { DurationField, SizeField, useZones } from 'ui/pickers';
import { convertByteToInt, convertToByte } from 'utils';

const whole = yup
  .number()
  .typeError(m('Enter a whole number.'))
  .integer(m('Enter a whole number.'))
  .required(m('Enter a whole number.'));

const schema = yup.object({
  name: yup.string().trim().required(m('Write a name.')),
  duration: whole,
  price: whole,
  ip_limit: whole,
  discount: whole.test(
    'price',
    m('The discount is larger than the price.'),
    (value, { parent }) => !value || value <= parent.price
  ),
  data_limit: yup
    .number()
    .typeError(m('Enter a number of GB.'))
    .required(m('Enter a number of GB.')),
  host_zone_ids: yup.array().min(1, m('Choose at least one zone.'))
});

const EMPTY = {
  name: '',
  duration: 30,
  price: '',
  ip_limit: 0,
  discount: 0,
  data_limit: 0,
  host_zone_ids: [],
  enable: true
};

const shownSize = (service) => Number(convertByteToInt(service.data_limit || 0).toFixed(3));

const ServiceForm = ({ service, onClose }) => {
  const zones = useZones();
  const save = (values) => {
    const body = {
      ...values,
      name: values.name.trim(),
      // the size in the form is rounded: one that was not edited stays as it is
      data_limit:
        service && Number(values.data_limit) === shownSize(service)
          ? service.data_limit || 0
          : Math.round(convertToByte(values.data_limit))
    };
    const request = service
      ? HttpService().put(`services/${service.id}`, body)
      : HttpService().post('services', body);
    return request.then(() => {
      notify(service ? t('Saved.') : t('The service is created.'));
      refreshAll();
    });
  };
  return (
    <FormPanel
      title={service ? t('Edit service') : t('New service')}
      initial={
        service
          ? {
              ...service,
              data_limit: shownSize(service),
              ip_limit: service.ip_limit ?? 0,
              host_zone_ids: service.host_zone_ids || service.host_zones?.map(({ id }) => id) || []
            }
          : EMPTY
      }
      schema={schema}
      save={save}
      submit={service ? t('Save') : t('Create service')}
      onClose={onClose}
    >
      <TextField name="name" label={t('Name')} required />
      <DurationField name="duration" label={t('Duration, days')} />
      <NumberField name="price" label={t('Price, Toman')} required />
      <NumberField name="discount" label={t('Discount, Toman')} hint={t('Taken off the price')} />
      <NumberField name="ip_limit" label={t('IP limit')} hint={t('0 is unlimited')} required />
      <SizeField name="data_limit" label={t('Data, GB')} required />
      <ManyField name="host_zone_ids" label={t('Zones')} required options={zones} />
      <CheckField name="enable" label={t('Enabled')} hint={t('Customers can buy it')} />
    </FormPanel>
  );
};

export default ServiceForm;
