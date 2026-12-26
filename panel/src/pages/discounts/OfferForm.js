import { useState } from 'react';
import { Form, Formik } from 'formik';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { named } from 'pages/payments/PaymentForm';
import { saveOffer } from 'services/discountService';
import { refreshAll, useGet } from 'ui/data';
import { errorText } from 'ui/errors';
import { CheckField, DateField, ManyField, NumberField, SelectField, TextField } from 'ui/fields';
import { copyName, listed } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { Button, Note, notify } from 'ui/kit';
import { FormProblem } from 'ui/Panel';
import { Loaded } from 'ui/Record';
import { useTitle } from 'ui/title';
import { preferences } from 'utils/preferences';
import {
  coveredServices,
  emptyValues,
  generateCode,
  offerSchema,
  offerSummary,
  serverErrors,
  toFormValues,
  toPayload
} from './discountFormat';

const KINDS = [
  { id: 'shared', name: m('Shared code') },
  { id: 'personal', name: m('Personal codes') }
];
const TYPES = [
  { id: 'percent', name: m('Percent') },
  { id: 'fixed', name: m('Fixed amount') }
];
export const CONDITIONS = [
  ['min_purchases', 'max_purchases', m('Purchases so far')],
  ['min_order_amount', 'max_order_amount', m('Order amount, Toman')],
  ['min_total_spent', 'max_total_spent', m('Total spent so far, Toman')],
  ['min_balance', 'max_balance', m('Wallet balance, Toman')],
  ['min_member_days', 'max_member_days', m('Days since joining')]
];
const ALL = { enable: -1, sort: 'name' };

/** Also the disabled ones: an old offer may still name them. */
export const useAllServices = () => useGet('services', ALL).data?.services || [];

const Fields = ({ values, setFieldValue, isEditing, services }) => {
  const isPersonal = values.kind === 'personal';
  const isPercent = values.discount_type === 'percent';
  const zone = t('Time zone: {zone}', { zone: preferences().time_zone });
  return (
    <>
      <h2>{t('Discount')}</h2>
      <TextField name="name" label={t('Name')} required maxLength={128} />
      <SelectField
        name="kind"
        label={t('Kind')}
        options={named(KINDS)}
        disabled={isEditing}
        hint={
          isPersonal
            ? t('One code per customer, made when a campaign sends it. Cannot change after saving')
            : t('One code for everyone. Cannot change after saving')
        }
      />
      {!isPersonal && (
        <>
          <TextField
            name="code"
            label={t('Code')}
            required
            disabled={isEditing}
            dir="ltr"
            maxLength={32}
            hint={t('4 to 32 letters, digits, _ or -. Cannot change after saving')}
          />
          {!isEditing && (
            <Button onClick={() => setFieldValue('code', generateCode())}>
              {t('Generate code')}
            </Button>
          )}
        </>
      )}
      <SelectField name="discount_type" label={t('Discount type')} options={named(TYPES)} />
      <NumberField
        decimal={isPercent}
        name="discount_value"
        label={isPercent ? t('Discount, percent') : t('Discount, Toman')}
        required
        hint={isPercent ? t('1 to 100') : undefined}
      />
      {isPercent && (
        <NumberField
          name="max_discount"
          label={t('Largest discount, Toman')}
          hint={t('Leave empty for no cap')}
        />
      )}
      <CheckField
        name="stacks_with_service_discount"
        label={t("Add to the service's own discount")}
      />

      <h2>{t('When')}</h2>
      <DateField time name="starts_at" label={t('Starts')} hint={zone} />
      <DateField time name="ends_at" label={t('Ends')} hint={zone} />
      {isPersonal && (
        <NumberField
          name="valid_days"
          label={t('Each code works for, days')}
          hint={t('Counted from the day the code is sent. Empty: until the offer ends')}
        />
      )}

      <h2>{t('Which services')}</h2>
      <CheckField name="all_services" label={t('All services')} />
      {!values.all_services && (
        <ManyField
          name="service_ids"
          label={t('Services')}
          required
          options={services.map(({ id, name, enable }) => ({
            id,
            name: enable ? name : `${name}, ${t('Disabled')}`
          }))}
        />
      )}

      <h2>{t('Who can use it')}</h2>
      <CheckField name="first_purchase_only" label={t('First purchase only')} />
      {CONDITIONS.slice(values.first_purchase_only ? 1 : 0).map(([low, high, name]) => (
        <fieldset className="field" key={low}>
          <legend>{t(name)}</legend>
          <div className="pair">
            <NumberField name={low} label={t('at least')} />
            <NumberField
              name={high}
              label={t('at most')}
              hint={high === 'max_purchases' ? t('0 means first purchase only') : undefined}
            />
          </div>
        </fieldset>
      ))}
      <TextField
        name="channel"
        label={t('Required channel')}
        dir="ltr"
        hint={t(
          'Optional: the customer must be a member. @name or a t.me link of a public channel, besides the main one. The bot must be an admin there.'
        )}
      />

      <h2>{t('Limits')}</h2>
      <NumberField name="max_uses" label={t('Total uses')} hint={t('Empty for no limit')} />
      {!isPersonal && <NumberField name="max_uses_per_user" label={t('Uses per customer')} />}
    </>
  );
};

const Summary = ({ values, services }) => {
  const chosen = services.filter(({ id }) => values.service_ids.includes(id));
  const covered =
    values.discount_type === 'fixed' || Number(values.discount_value) >= 100
      ? coveredServices(
          values.discount_type === 'fixed' ? values.discount_value : Infinity,
          values.all_services ? services.filter(({ enable }) => enable) : chosen
        )
      : [];
  const text = offerSummary(values);
  return (
    <aside>
      <h2>{t('Summary')}</h2>
      {text ? (
        <p>
          <strong>{values.kind === 'shared' ? ltr(values.code.toUpperCase()) : values.name}</strong>{' '}
          {text}
        </p>
      ) : (
        <p className="muted">{t('Enter the discount to see it in one line.')}</p>
      )}
      {covered.length > 0 && (
        <Note red>
          {t('This covers the full price of {services}. They would be free.', {
            services: listed(...covered.map(({ name }) => name))
          })}
        </Note>
      )}
    </aside>
  );
};

const Editor = ({ id, initial }) => {
  const navigate = useNavigate();
  const services = useAllServices();
  const title = id ? t('Edit discount') : t('New discount');
  useTitle(title);

  const submit = (values, { setErrors, setStatus, setTouched }) => {
    setStatus('');
    return saveOffer(id, toPayload(values))
      .then(({ data }) => {
        notify(t('Saved.'));
        navigate(`/discounts/${data.id}`, { replace: true, state: { beside: true } });
        refreshAll();
      })
      .catch((error) => {
        const { fields, message } = serverErrors(error);
        const names = Object.keys(fields);
        setTouched(Object.fromEntries(names.map((name) => [name, true])), false);
        setErrors(fields);
        setStatus(message || (names.length ? '' : errorText(error)));
      });
  };

  return (
    <>
      <h1>{title}</h1>
      <Formik initialValues={initial} validationSchema={offerSchema} onSubmit={submit}>
        {({ values, setFieldValue, isSubmitting }) => (
          <div className="write">
            <Form noValidate>
              <Fields {...{ values, setFieldValue, services }} isEditing={Boolean(id)} />
              <FormProblem />
              <div className="actions">
                <Button type="submit" kind="pri" busy={isSubmitting}>
                  {t('Save offer')}
                </Button>
                <Button to={id ? `/discounts/${id}` : '/discounts'}>{t('Cancel')}</Button>
              </div>
            </Form>
            <Summary values={values} services={services} />
          </div>
        )}
      </Formik>
    </>
  );
};

const OfferForm = () => {
  const { id } = useParams();
  const from = useLocation().state?.from;
  // read once: a refresh must not replace what is being typed
  const [initial] = useState(() =>
    from
      ? {
          ...toFormValues(from),
          name: copyName(from.name),
          code: ''
        }
      : emptyValues()
  );
  const offer = useGet(id ? `discounts/${id}` : null);
  return (
    <div className="ui">
      {id ? (
        <Loaded state={offer} missing={t('This offer does not exist')} back="/discounts">
          {(data) => <Editor key={id} id={id} initial={toFormValues(data)} />}
        </Loaded>
      ) : (
        <Editor initial={initial} />
      )}
    </div>
  );
};

export default OfferForm;
