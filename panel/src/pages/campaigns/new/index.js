import { useEffect, useRef, useState } from 'react';
import { Form, Formik } from 'formik';
import { useLocation, useNavigate } from 'react-router-dom';
import * as yup from 'yup';
import HttpService from 'components/httpService';
import { refreshAll, useGet } from 'ui/data';
import { SelectField, TextField } from 'ui/fields';
import { copyName } from 'ui/format';
import { m, t } from 'ui/i18n';
import { unsure } from 'ui/errors';
import { Button, Note, notify, Segments } from 'ui/kit';
import { FormProblem } from 'ui/Panel';
import { useTitle } from 'ui/title';
import { CODE_TOKEN, LINK_TOKEN, countCodes, limitFor, needsDays } from '../campaignFormat';
import { keyboardToRows, rowsError, rowsToKeyboard, usesCode } from '../keyboardBuilder';
import { visibleLength } from '../telegramHtml';
import { Audience, audienceOf } from './Audience';
import { ButtonsField } from './ButtonsField';
import { MessageField } from './MessageField';
import Preview from './Preview';
import SendConfirm from './SendConfirm';
import { SendTest } from './SendTest';

const NAME_TOKEN = '{first_name}';
const ENABLED = { enable: 1, sort: 'name' };

/** An empty campaign, or a copy of `from`. */
export const startOf = (from) =>
  from
    ? {
        name: copyName(from.name),
        segment: from.segment,
        segment_days: from.segment_days ?? 7,
        message: from.message,
        photo_url: from.photo_url || '',
        discount_offer_id: from.discount_offer_id ?? null,
        rows: keyboardToRows(from.keyboard)
      }
    : {
        name: '',
        segment: 'all',
        segment_days: 7,
        message: '',
        photo_url: '',
        discount_offer_id: null,
        rows: []
      };

const lengthOf = ({ message, photo_url: photo }) => ({
  length: visibleLength(message),
  limit: limitFor({
    hasPhoto: Boolean(photo),
    placeholders: message.split(NAME_TOKEN).length - 1,
    codes: countCodes(message),
    links: message.split(LINK_TOKEN).length - 1
  })
});

const DAYS = m('Enter a whole number of days from 1 to 365.');

export const campaignSchema = yup.object({
  name: yup.string().trim().required(m('Write a name.')).max(128, m('At most 128 characters.')),
  segment_days: yup
    .number()
    .nullable()
    .when('segment', {
      is: needsDays,
      then: (days) => days.typeError(DAYS).required(DAYS).integer(DAYS).min(1, DAYS).max(365, DAYS),
      otherwise: () => yup.mixed()
    }),
  message: yup
    .string()
    .required(m('Write a message.'))
    .test('limit', m('The message is too long for Telegram.'), (value, { parent }) => {
      const { length, limit } = lengthOf({ ...parent, message: value || '' });
      return length <= limit;
    })
    .test(
      'code',
      () => t('Add {code} to the message, or remove the offer.', { code: CODE_TOKEN }),
      (value, { parent }) => parent.discount_offer_id === null || countCodes(value || '') > 0
    )
    .test(
      'nocode',
      () => t('Remove {code}, or pick an offer.', { code: CODE_TOKEN }),
      (value, { parent }) => parent.discount_offer_id !== null || countCodes(value || '') === 0
    ),
  photo_url: yup
    .string()
    .test(
      'url',
      m('Write an address that starts with http.'),
      (value) => !value || /^https?:\/\//.test(value)
    ),
  rows: yup
    .array()
    .test('rows', m('Correct the marked buttons.'), (rows) => rowsError(rows || []) === null)
    .test(
      'usecode',
      m('Remove the button “Use discount code”, or pick an offer.'),
      (rows, { parent }) => parent.discount_offer_id !== null || !usesCode(rows || [])
    )
});

const contentOf = (values) => ({
  message: values.message,
  keyboard: rowsToKeyboard(values.rows),
  photo_url: values.photo_url || null,
  discount_offer_id: values.discount_offer_id
});

const offerName = ({ name, kind, code }) =>
  kind === 'personal'
    ? t('{name} (personal codes)', { name })
    : t('{name} ({code})', { name, code });

const Composer = ({ form, sending, onClose }) => {
  const navigate = useNavigate();
  const { values, setFieldValue, setValues, dirty } = form;
  const area = useRef();
  const [side, setSide] = useState('write');
  const [withName, setWithName] = useState(true);
  const [tested, setTested] = useState(null);
  const services = useGet('services', ENABLED);
  const usable = useGet('discounts/usable');
  const offers = usable.data?.discounts;
  const offerId = values.discount_offer_id;
  const offer = offers?.find(({ id }) => id === offerId);
  const content = JSON.stringify(contentOf(values));

  // a copy keeps its offer only while that can still be sent
  const isGone = Boolean(offers) && offerId !== null && !offer;
  useEffect(() => {
    if (isGone) setFieldValue('discount_offer_id', null);
  }, [isGone, setFieldValue]);

  // shortcut: this only guards closing and reloading the tab. BrowserRouter cannot stop a link of
  // the menu; use a data router and useBlocker to cover that.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const pickOffer = (picked) => {
    const { message } = values;
    if (!picked || message.includes(CODE_TOKEN)) return;
    const at = area.current?.selectionStart ?? message.length;
    setValues({
      ...values,
      discount_offer_id: picked.id,
      message: message.slice(0, at) + CODE_TOKEN + message.slice(at)
    });
  };

  const send = () =>
    HttpService()
      .post('campaigns', { name: values.name.trim(), ...audienceOf(values), ...contentOf(values) })
      .then(() => {
        notify(t('The campaign is started.'));
        navigate('/campaigns');
        refreshAll();
      })
      .catch(
        unsure(
          m(
            'No clear answer from the server. Check the list before you try again: it may be sent already.'
          )
        )
      );

  const failed = [services, usable].filter((one) => one.failed && !one.data);
  return (
    <>
      <div className="phone-only">
        <Segments
          label={t('Show')}
          options={[
            { id: 'write', name: t('Write') },
            { id: 'preview', name: t('Preview') }
          ]}
          value={side}
          onChange={setSide}
        />
      </div>
      <div className={`write only-${side}`}>
        <Form noValidate>
          {failed.length > 0 && (
            <Note red>
              {t('The services or the discount offers could not be loaded.')}{' '}
              <Button onClick={() => failed.forEach(({ reload }) => reload())}>{t('Retry')}</Button>
            </Note>
          )}
          <TextField name="name" label={t('Campaign name')} required maxLength={128} />
          <Audience values={values} />

          <h2>{t('Message')}</h2>
          <SelectField
            name="discount_offer_id"
            label={t('Discount offer')}
            empty={t('None')}
            options={(offers || []).map((one) => ({ id: one.id, name: offerName(one) }))}
            onEdit={pickOffer}
            hint={
              offer?.kind === 'personal'
                ? t('Each customer gets their own single-use code in place of {code}', {
                    code: CODE_TOKEN
                  })
                : t('Optional. {code} in the message is replaced by the code.', {
                    code: CODE_TOKEN
                  })
            }
          />
          <MessageField
            name="message"
            area={area}
            tokens={[NAME_TOKEN, LINK_TOKEN, ...(offerId === null ? [] : [CODE_TOKEN])]}
            {...lengthOf(values)}
          />
          <TextField
            name="photo_url"
            label={t('Photo address')}
            dir="ltr"
            inputMode="url"
            hint={t('Leave empty for a message without a photo')}
          />

          <h2>{t('Buttons')}</h2>
          <ButtonsField
            name="rows"
            services={services.data?.services || []}
            hasOffer={offerId !== null}
          />

          <FormProblem />
          <div className="actions">
            <Button type="submit" kind="pri">
              {t('Send campaign')}
            </Button>
            <Button to="/campaigns">{t('Cancel')}</Button>
          </div>
        </Form>
        <aside>
          <h2>{t('Preview')}</h2>
          <Preview
            message={values.message}
            photoUrl={values.photo_url}
            rows={values.rows}
            withName={withName}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={withName}
              onChange={({ target }) => setWithName(target.checked)}
            />
            {t('Show a sample first name')}
          </label>
          <SendTest
            url="campaigns/test_send"
            body={contentOf(values)}
            disabled={!values.message.trim()}
            onSent={() => setTested(content)}
          >
            {tested && (
              <span className="muted">
                {tested === content ? t('Tested') : t('Not tested since the last change')}
              </span>
            )}
          </SendTest>
        </aside>
      </div>
      {sending && <SendConfirm {...{ values, offer, send, onClose }} />}
    </>
  );
};

const NewCampaign = () => {
  const { state } = useLocation();
  const [initial] = useState(() => startOf(state?.from));
  const [sending, setSending] = useState(false);
  useTitle(t('New campaign'));
  return (
    <div className="ui">
      <h1>{t('New campaign')}</h1>
      <Formik
        initialValues={initial}
        validationSchema={campaignSchema}
        onSubmit={() => setSending(true)}
      >
        {(form) => <Composer form={form} sending={sending} onClose={() => setSending(false)} />}
      </Formik>
    </div>
  );
};

export default NewCampaign;
