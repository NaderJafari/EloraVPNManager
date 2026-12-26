import { useGet } from 'ui/data';
import { SelectField } from 'ui/fields';
import { when } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { Chip } from 'ui/kit';
import { activityText } from './activityText';

/** One word for an admin: what stops them from working comes first. */
export const statusOf = ({ enable, must_change_password: mustChange }) => {
  if (!enable) return [m('Disabled'), ''];
  return mustChange ? [m('Must change password'), 'wait'] : [m('Active'), 'ok'];
};
export const AdminStatus = ({ admin }) => {
  const [name, tone] = statusOf(admin);
  return <Chip tone={tone}>{t(name)}</Chip>;
};

export const nameOf = (admin) => admin.full_name || admin.username;
export const roleOf = ({ role }) => (role === 'owner' ? t('Owner') : t('Admin'));
export const telegramOf = ({ telegram_id: id, telegram_username: name }) => {
  if (!id) return t('Not linked');
  return ltr(name ? `@${name}` : id);
};
export const lastSignIn = ({ last_login_at: at }) => (at ? when(at) : t('Never'));

export const adminList = {
  path: '/admins',
  url: 'admins',
  name: 'admins',
  title: m('Admins'),
  // the server answers with all of them, and cannot search
  size: 1000,
  pick: ({ username, full_name: name }, params) =>
    `${username} ${name || ''}`.toLowerCase().includes((params.get('q') || '').toLowerCase()),
  open: ({ id }) => `/admins/${id}`,
  side: (admin) => [
    <bdi key="name">{nameOf(admin)}</bdi>,
    <AdminStatus key="status" admin={admin} />,
    ltr(admin.username),
    roleOf(admin)
  ],
  columns: [
    { head: m('Name'), cell: (admin) => <bdi>{nameOf(admin)}</bdi> },
    { head: m('Username'), cell: ({ username }) => ltr(username) },
    { head: m('Role'), cell: roleOf },
    { head: m('Telegram'), cell: telegramOf },
    { head: m('Last sign-in'), cell: lastSignIn },
    { head: m('Status'), cell: (admin) => <AdminStatus admin={admin} /> }
  ]
};

const useAdmins = () =>
  (useGet('admins').data?.admins || []).map((admin) => ({ id: admin.id, name: nameOf(admin) }));
const AdminInput = (props) => <SelectField {...props} empty={t('Any')} options={useAdmins()} />;
const AdminName = ({ value }) => (
  <bdi>{useAdmins().find(({ id }) => String(id) === value)?.name || value}</bdi>
);

export const activityList = {
  path: '/admins/activity',
  url: 'admins/activity',
  name: 'activity',
  title: m('Admins'),
  noSearch: true,
  filters: [{ name: 'admin_id', label: m('Admin'), Input: AdminInput, Shown: AdminName }],
  columns: [
    { head: m('When'), cell: (row) => when(row.created_at) },
    { head: m('What'), cell: (row) => <bdi>{activityText(row)}</bdi> },
    { head: m('IP address'), cell: ({ ip }) => ltr(ip || '—') }
  ]
};
