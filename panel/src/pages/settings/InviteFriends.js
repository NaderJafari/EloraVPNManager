import { useContext, useEffect, useRef, useState } from 'react';
import { useFormikContext } from 'formik';
import { UNSAFE_NavigationContext, useLocation } from 'react-router-dom';
import * as yup from 'yup';
import { sampleInviteLink } from 'pages/campaigns/invite/inviteFormat';
import Preview from 'pages/campaigns/new/Preview';
import { saveReferralSettings } from 'services/referralService';
import { refreshAll, useGet } from 'ui/data';
import { Confirm } from 'ui/Dialog';
import { NumberField, SelectField, TextField } from 'ui/fields';
import { num } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Button, notify } from 'ui/kit';
import { PageForm } from 'ui/Panel';
import { Loaded } from 'ui/Record';
import {
  inviteMessageFits,
  renderSharePreview,
  shareTextFits,
  shareTextPlacementError,
  validateLevels
} from './inviteLogic';

const whole = (max, error) =>
  yup.number().typeError(error).required(error).integer(error).min(0, error).max(max, error);

const schema = yup.object({
  levels: yup.array().test({
    name: 'levels',
    test(value) {
      const message = validateLevels(value);
      return message ? this.createError({ message }) : true;
    }
  }),
  friend_bonus: whole(1000000, m('Must be 0 to 1,000,000.')),
  order_percent: whole(100, m('Must be 0 to 100.')),
  monthly_cap: whole(100000, m('Must be 0 to 100,000.')),
  invite_message: yup
    .string()
    .required(m('Enter the invite message.'))
    .test('has-link', m('The message must contain {invite_link}.'), (value) =>
      Boolean(value?.includes('{invite_link}'))
    )
    .test(
      'fits',
      m('Too long for one Telegram message. Shorten it (about 4,000 characters fit).'),
      (value) => !value || inviteMessageFits(value)
    ),
  share_text: yup
    .string()
    .trim()
    .required(m('Enter the share text.'))
    .test(
      'fits',
      m('Too long for the share button. About 300 Persian or 1,900 English characters fit.'),
      (value) => !value || shareTextFits(value)
    )
    .test('placement', (value, context) => {
      const message = value ? shareTextPlacementError(value) : null;
      return message ? context.createError({ message }) : true;
    }),
  button_label: yup
    .string()
    .required(m('Enter a button label.'))
    .max(64, m('Use at most 64 characters.'))
});

const save = (values) =>
  saveReferralSettings({ ...values, order_percent: Number(values.order_percent) }).then(() => {
    notify(t('Saved.'));
    refreshAll();
  });

// Save is far below most fields, so the first wrong one gets the focus
const FocusFirstError = () => {
  const { submitCount, isSubmitting } = useFormikContext();
  const anchor = useRef(null);
  useEffect(() => {
    if (!submitCount || isSubmitting) return;
    const wrong = anchor.current
      .closest('form')
      .querySelector('#levels-error, [aria-invalid="true"]');
    wrong?.focus();
    wrong?.scrollIntoView?.({ block: 'center' });
  }, [submitCount, isSubmitting]);
  return <span ref={anchor} />;
};

// A reload and links inside the panel would drop unsaved changes without a word. The tabs of the
// settings do not: this form stays there.
// shortcut: the Back button of the browser is not covered; needs a data router (useBlocker).
const WarnOnLeave = () => {
  const { dirty } = useFormikContext();
  const { navigator } = useContext(UNSAFE_NavigationContext);
  const { pathname: here } = useLocation();
  const [leave, setLeave] = useState(null);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const { push } = navigator;
    navigator.push = (to, ...rest) => {
      const go = () => push.call(navigator, to, ...rest);
      if (
        String(to.pathname ?? to)
          .split('?')[0]
          .endsWith(here)
      )
        go();
      else setLeave(() => go);
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      navigator.push = push;
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty, navigator, here]);

  return (
    leave && (
      <Confirm
        title={t('Leave without saving?')}
        ok={t('Leave')}
        bad
        run={leave}
        onClose={() => setLeave(null)}
      >
        {t('Your changes to the invite settings are lost.')}
      </Confirm>
    )
  );
};

const Levels = () => {
  const { values, errors, touched, setFieldValue } = useFormikContext();
  const { levels } = values;
  const box = useRef();
  const error = touched.levels && typeof errors.levels === 'string' && errors.levels;
  const payOn = [
    { id: 'purchase', name: t('After the first purchase') },
    { id: 'join', name: t('On joining') }
  ];

  const add = () =>
    setFieldValue('levels', [
      ...levels,
      {
        from_count: (levels[levels.length - 1]?.from_count || 0) + 1,
        points: 0,
        pay_on: 'purchase'
      }
    ]);

  const remove = (index) => {
    const next = levels.filter((_, i) => i !== index);
    // the first level always starts at 0
    if (index === 0 && next.length) next[0] = { ...next[0], from_count: 0 };
    // the pressed button goes away: the level beside it gets the focus
    const beside = index === levels.length - 1 ? index - 1 : index;
    setFieldValue('levels', next);
    box.current.querySelector(`[name="levels[${beside}].points"]`)?.focus();
  };

  return (
    <div
      ref={box}
      role="group"
      aria-labelledby="levels"
      aria-describedby={error ? 'levels-error' : undefined}
    >
      <h2 id="levels">{t('Reward levels')}</h2>
      <p className="muted">
        {t(
          'An inviter earns the points of the highest level they have reached. The server sets how many toman a point is worth. “On joining” pays once the friend is in your channel, or has opened the bot when no channel is set.'
        )}
      </p>
      {levels.map((_, index) => (
        <fieldset className="level" key={index}>
          <legend>{t('Level {n}', { n: index + 1 })}</legend>
          <NumberField
            name={`levels[${index}].from_count`}
            label={t('Rewarded friends so far')}
            disabled={index === 0}
          />
          <NumberField name={`levels[${index}].points`} label={t('Points')} />
          <SelectField name={`levels[${index}].pay_on`} label={t('Paid|when')} options={payOn} />
          <Button
            disabled={levels.length === 1}
            aria-label={t('Remove level {n}', { n: index + 1 })}
            onClick={() => remove(index)}
          >
            {t('Remove')}
          </Button>
        </fieldset>
      ))}
      {error && (
        <p className="error" id="levels-error" role="alert" tabIndex={-1}>
          {error}
        </p>
      )}
      <div className="actions">
        <Button onClick={add}>{t('Add level')}</Button>
      </div>
      <h2>{t('Other rewards')}</h2>
      <div className="pair">
        <NumberField
          name="friend_bonus"
          label={t('Points for the new friend')}
          hint={t('0 to {max}', { max: num(1000000) })}
        />
        <SelectField name="friend_pay_on" label={t('Paid|when')} options={payOn} />
      </div>
      <NumberField
        decimal
        name="order_percent"
        label={t('Percent of every order')}
        hint={t(
          '0 to 100. The inviter also gets this part of every completed order of an invited friend, as points.'
        )}
      />
      <NumberField
        name="monthly_cap"
        label={t('Most rewarded friends in a month')}
        hint={t('For each inviter. 0 is unlimited')}
      />
    </div>
  );
};

const InviteForm = ({ settings, botName }) => {
  const link = sampleInviteLink(botName);
  return (
    <PageForm initial={settings} schema={schema} save={save}>
      {({ values }) => (
        <>
          <Levels />
          <h2>{t('Messages')}</h2>
          <TextField
            name="invite_message"
            label={t('Invite message')}
            area
            rows={6}
            hint={t(
              'It must contain {invite_link}, the own link of the customer. {first_name} is their first name.'
            )}
          />
          <TextField
            name="button_label"
            label={t('Label of the share button')}
            maxLength={64}
            hint={t('At most 64 characters')}
          />
          <section aria-label={t('What the customer gets')}>
            <p className="muted">{t('What the customer gets')}</p>
            <Preview
              message={String(values.invite_message ?? '')
                .split('{invite_link}')
                .join(link)}
              rows={[[{ text: values.button_label }]]}
              withName
            />
          </section>
          <TextField
            name="share_text"
            label={t('Share text')}
            area
            rows={3}
            hint={t(
              'The customer sends it to friends. {invite_link} sets the place of the link; without it the link comes first.'
            )}
          />
          <section aria-label={t('What the friend gets')}>
            <p className="muted">{t('What the friend gets')}</p>
            <div className="bubble" dir="auto">
              {renderSharePreview(values.share_text ?? '', link)}
            </div>
          </section>
          <FocusFirstError />
          <WarnOnLeave />
        </>
      )}
    </PageForm>
  );
};

const InviteFriends = () => {
  const settings = useGet('referral/settings');
  // only the previews need it: when it fails they show a placeholder
  const bot = useGet('campaigns/invite/bot');
  return (
    <Loaded state={settings}>
      {(data) => <InviteForm settings={data} botName={bot.data?.bot_user_name} />}
    </Loaded>
  );
};

export default InviteFriends;
