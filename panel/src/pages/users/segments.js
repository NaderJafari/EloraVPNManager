import { m } from 'ui/i18n';

// Quick-filter segments; ids match UserSegment in src/users/service.py.
const SEGMENTS = [
  { id: 'all', name: m('All') },
  { id: 'active', name: m('Active customers') },
  { id: 'debt', name: m('In debt') },
  { id: 'balance', name: m('Has balance') },
  { id: 'referrers', name: m('Referrers') },
  { id: 'no_accounts', name: m('No accounts') },
  { id: 'new', name: m('New (7 days)') },
  { id: 'disabled', name: m('Disabled / banned') }
];

export default SEGMENTS;
