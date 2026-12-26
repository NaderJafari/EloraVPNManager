import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import HttpService from 'components/httpService';
import { refreshAll, useGet } from 'ui/data';
import { Remove } from 'ui/Dialog';
import { days, id as numberOf, listed, num, when } from 'ui/format';
import { t } from 'ui/i18n';
import { Button, Facts, notify, OnOff } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import { sizeOf } from './list';
import ServiceForm from './ServiceForm';

const Details = ({ service }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  useTitle(service.name);

  return (
    <>
      <Record
        title={<bdi>{service.name}</bdi>}
        sub={<OnOff on={service.enable} />}
        big={
          <>
            {num(service.price - service.discount)} <span className="unit">{t('Toman')}</span>
          </>
        }
        body={
          service.discount > 0 && (
            <p className="muted">{t('instead of {price}', { price: num(service.price) })}</p>
          )
        }
        actions={
          <>
            <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
            <Button kind="del" onClick={() => setOpen('delete')}>
              {t('Delete')}
            </Button>
          </>
        }
        sections={[
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('Number'), numberOf(service.id)],
                [t('Duration'), days(service.duration)],
                [t('Data'), sizeOf(service.data_limit)],
                [t('IP limit'), service.ip_limit ? num(service.ip_limit) : t('Unlimited')],
                [t('Price'), num(service.price)],
                [t('Discount'), num(service.discount)],
                [
                  t('Zones'),
                  <bdi key="zones">
                    {listed(...(service.host_zones || []).map(({ name }) => name)) || t('None')}
                  </bdi>
                ],
                [t('Created'), when(service.created_at)],
                [t('Changed'), when(service.modified_at)]
              ]}
            />
          ]
        ]}
      />
      {open === 'edit' && <ServiceForm service={service} onClose={close} />}
      {open === 'delete' && (
        <Remove
          name={service.name}
          url={`services/${service.id}`}
          list="/services"
          onClose={() => setOpen(null)}
        >
          {t(
            'A service that has orders cannot be deleted: turn it off instead. This cannot be undone.'
          )}
        </Remove>
      )}
    </>
  );
};

const Service = () => {
  const service = useGet(`services/${useParams().id}`);
  return (
    <div className="ui">
      <Loaded state={service} missing={t('This service does not exist')} back="/services">
        {(data) => <Details key={data.id} service={data} />}
      </Loaded>
    </div>
  );
};

export default Service;
