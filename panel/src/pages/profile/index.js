import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate, useSearchParams } from 'react-router-dom';
import * as yup from 'yup';
import useMe from 'hooks/useMe';
import { visiblePages } from 'layout/MenuConfig';
import { contact } from 'pages/admins/AdminForm';
import { roleOf } from 'pages/admins/list';
import { signOutEverywhere } from 'services/adminService';
import { saveMe } from 'store/action/me';
import { Confirm } from 'ui/Dialog';
import { CheckField, SelectField, TextField } from 'ui/fields';
import { clearSession, digits, ltr, m, t } from 'ui/i18n';
import { Button, Facts, notify } from 'ui/kit';
import { PageForm } from 'ui/Panel';
import { Tabs } from 'ui/Tabs';
import { timeZones } from 'utils/timeZones';
import PasswordForm from './PasswordForm';
import Telegram from './Telegram';

/** Saves only the fields named here, so one tab never overwrites another. */
const ProfileForm = ({ fields, schema, children }) => {
  const me = useMe();
  const dispatch = useDispatch();
  return (
    <PageForm
      initial={Object.fromEntries(fields.map((name) => [name, me[name] ?? '']))}
      schema={schema}
      save={(values) => dispatch(saveMe(values)).then(() => notify(t('Saved.')))}
    >
      {children}
    </PageForm>
  );
};

const About = () => {
  const me = useMe();
  return (
    <>
      <Facts
        rows={[
          [t('Username'), ltr(me.username)],
          [t('Role'), roleOf(me)]
        ]}
      />
      <ProfileForm
        fields={['full_name', 'email_address', 'phone_number']}
        schema={yup.object(contact)}
      >
        <TextField name="full_name" label={t('Name')} autoComplete="name" />
        <TextField name="email_address" label={t('Email')} dir="ltr" autoComplete="email" />
        <TextField name="phone_number" label={t('Phone')} dir="ltr" autoComplete="tel" />
      </ProfileForm>
    </>
  );
};

const Security = () => {
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const signOut = () =>
    signOutEverywhere().then(() => {
      clearSession();
      navigate('/login');
    });
  return (
    <>
      <PasswordForm onDone={() => notify(t('Password changed. Other devices are signed out.'))} />
      <h2>{t('Other devices')}</h2>
      <p>
        {t(
          'Lost a phone, or used a computer that is not yours? This ends every login of yours, this one too.'
        )}
      </p>
      <Button kind="del" onClick={() => setLeaving(true)}>
        {t('Sign out everywhere')}
      </Button>
      {leaving && (
        <Confirm
          title={t('Sign out everywhere?')}
          ok={t('Sign out')}
          bad
          run={signOut}
          onClose={() => setLeaving(false)}
        >
          {t('Every device that uses your account has to sign in again, this one too.')}
        </Confirm>
      )}
    </>
  );
};

const TelegramTab = () => (
  <>
    <Telegram />
    <h2>{t('Bot alerts')}</h2>
    <ProfileForm fields={['alert_receipts', 'alert_system']}>
      <CheckField name="alert_receipts" label={t('Payment receipts')} />
      <CheckField name="alert_system" label={t('System problems')} />
    </ProfileForm>
  </>
);

const PREFERENCES = ['time_zone', 'date_format', 'language', 'start_page', 'rows_per_page'];

const Preferences = () => {
  const { role, time_zone: zone } = useMe();
  return (
    <ProfileForm fields={PREFERENCES}>
      <SelectField
        name="language"
        label={t('Language')}
        options={[
          { id: 'fa', name: 'فارسی' },
          { id: 'en', name: 'English' }
        ]}
        hint={t('For the panel and the help')}
      />
      <SelectField
        name="date_format"
        label={t('Dates')}
        options={[
          { id: 'jalali', name: t('Jalali') },
          { id: 'gregorian', name: t('Gregorian') }
        ]}
      />
      <SelectField
        name="time_zone"
        label={t('Time zone')}
        dir="ltr"
        options={timeZones(zone).map((id) => ({ id, name: id }))}
        hint={t('For the times you see. Reports and day filters stay on Tehran days for everyone.')}
      />
      <SelectField
        name="start_page"
        label={t('First page')}
        options={visiblePages(role).map(({ page, title }) => ({ id: page, name: t(title) }))}
      />
      <SelectField
        name="rows_per_page"
        label={t('Rows per table')}
        options={[10, 20, 30].map((id) => ({ id, name: digits(id) }))}
      />
    </ProfileForm>
  );
};

const TABS = [
  ['/profile', m('Profile'), About],
  ['/profile?tab=security', m('Security'), Security],
  ['/profile?tab=telegram', m('Telegram'), TelegramTab],
  ['/profile?tab=preferences', m('Preferences'), Preferences]
];

const MyProfile = () => {
  const [params] = useSearchParams();
  const tab = TABS.find(([to]) => to.endsWith(`=${params.get('tab')}`)) || TABS[0];
  const [current, , Content] = tab;
  return (
    <div className="ui">
      <h1>{t('My profile')}</h1>
      <Tabs label={t('Profile sections')} tabs={TABS} current={current} />
      <div className="narrow" key={current}>
        <Content />
      </div>
    </div>
  );
};

export default MyProfile;
