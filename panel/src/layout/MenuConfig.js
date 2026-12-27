import { m } from 'ui/i18n';

const groups = [
  {
    items: [
      { title: m('Waiting'), icon: 'waiting', page: 'waiting' },
      { title: m('Dashboard'), icon: 'dashboard', page: 'dashboard' }
    ]
  },
  {
    title: m('Customers'),
    icon: 'customers',
    items: [
      { title: m('Users'), page: 'users' },
      { title: m('Accounts'), page: 'accounts' },
      { title: m('Notifications'), page: 'notifications' }
    ]
  },
  {
    title: m('Money'),
    icon: 'money',
    items: [
      { title: m('Orders'), page: 'orders' },
      { title: m('Payments'), page: 'payments' },
      { title: m('Transactions'), page: 'transactions' },
      { title: m('Money Report'), page: 'reports' }
    ]
  },
  {
    title: m('Selling'),
    icon: 'selling',
    items: [
      { title: m('Services'), page: 'services' },
      { title: m('Discount Codes'), page: 'discounts' },
      { title: m('Campaigns'), page: 'campaigns' },
      { title: m('Auto Messages'), page: 'auto-messages' }
    ]
  },
  {
    title: m('Servers'),
    icon: 'servers',
    items: [
      { title: m('Zones'), page: 'zones', owner: true },
      { title: m('Hosts'), page: 'hosts', owner: true },
      { title: m('Inbounds'), page: 'inbounds', owner: true },
      { title: m('Inbound Configs'), page: 'inbounds/configs', owner: true }
    ]
  },
  {
    title: m('Panel'),
    icon: 'panel',
    items: [
      { title: m('Activity Log'), page: 'activity', owner: true },
      { title: m('Admins'), page: 'admins', owner: true },
      { title: m('Settings'), page: 'settings', owner: true },
      { title: m('Help'), page: 'help' },
      { title: m('My profile'), page: 'profile' }
    ]
  }
];

const pages = groups.flatMap((group) => group.items.map((item) => item.page));

/** The menu for a role: items marked `owner` are for owners only. */
export const visibleGroups = (role) =>
  groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.owner || role === 'owner')
    }))
    .filter(({ items }) => items.length > 0);

/** The pages a role can choose as its first one. */
export const visiblePages = (role) =>
  visibleGroups(role).flatMap(({ items }) => items.filter(({ page }) => page !== 'profile'));

export const titleOfPage = (page) =>
  groups.flatMap(({ items }) => items).find((item) => item.page === page)?.title;

/** The menu page a path belongs to: /orders/1 is Orders, /inbounds/configs is not Inbounds. */
export const activePage = (pathname) => {
  if (pathname === '/') return 'dashboard';
  return pages
    .filter((page) => `${pathname}/`.startsWith(`/${page}/`))
    .sort((a, b) => b.length - a.length)[0];
};

/**
 * The places from the menu page to `location`. A record that is opened from another one is added,
 * a place that is already in the path cuts it there.
 */
export const nextTrail = (trail, { pathname, search = '', state }) => {
  const here = { pathname, search };
  const page = activePage(pathname);
  const at = trail.findIndex((place) => place.pathname === pathname);
  if (at >= 0) return [...trail.slice(0, at), here];
  if (!page || pathname === '/' || pathname === `/${page}`) return [here];
  const root = trail[0] || { pathname: `/${page}`, search: '' };
  // the list beside a record and the guide change the place, they do not go deeper
  if (state?.beside || page === 'help') return [root, here];
  return [...(trail.length ? trail : [root]), here];
};
