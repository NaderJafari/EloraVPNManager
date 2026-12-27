import { useFormikContext } from 'formik';
import { useGet } from './data';
import { NumberField, SelectField } from './fields';
import { days, num } from './format';
import { t } from './i18n';
import { Button } from './kit';

/** Buttons that fill in a common value: `[value, name]`. */
export const Quick = ({ label, options, onPick }) => (
  <div className="actions" role="group" aria-label={label}>
    {options.map(([value, name]) => (
      <Button key={value} onClick={() => onPick(value)}>
        {name}
      </Button>
    ))}
  </div>
);

export const DurationField = ({ name, label }) => {
  const { setFieldValue } = useFormikContext();
  return (
    <>
      <NumberField name={name} label={label} />
      <Quick
        label={label}
        options={[1, 3, 7, 30, 60, 90, 180].map((count) => [count, days(count)])}
        onPick={(count) => setFieldValue(name, count)}
      />
    </>
  );
};

/** A size in GB; 0 has no limit. */
export const SizeField = ({ name, label, required }) => {
  const { setFieldValue } = useFormikContext();
  return (
    <>
      <NumberField
        decimal
        name={name}
        label={label}
        required={required}
        hint={t('0 is unlimited')}
      />
      <Quick
        label={label}
        options={[10, 30, 50, 100, 0].map((size) => [
          size,
          size ? t('{size} GB', { size: num(size) }) : t('Unlimited')
        ])}
        onPick={(size) => setFieldValue(name, size)}
      />
    </>
  );
};

export const useZones = () => useGet('host-zones').data?.host_zones || [];

const EVERY = { enable: -1 };

/** All services: a disabled one can be the plan of an old order or of the free test. */
export const useServices = () => useGet('services', EVERY).data?.services || [];

export const serviceName = (service) =>
  service.enable ? service.name : `${service.name}, ${t('Disabled')}`;

/** The plan of an order. `onPick` gets the whole service, or nothing for a custom plan. */
export const ServiceField = ({ name, label, onPick, ...props }) => {
  const saved = useFormikContext().initialValues[name];
  const services = useServices().filter(({ id, enable }) => enable || id === saved);
  return (
    <SelectField
      name={name}
      label={label}
      empty={t('Custom plan')}
      options={services.map((service) => ({
        ...service,
        name: [
          service.name,
          num(service.price - service.discount) +
            (service.discount
              ? ` (${t('instead of {price}', { price: num(service.price) })})`
              : ''),
          ...(service.host_zones || []).map((zone) => zone.name),
          !service.enable && t('Disabled')
        ]
          .filter(Boolean)
          .join(', ')
      }))}
      onEdit={onPick}
      {...props}
    />
  );
};
