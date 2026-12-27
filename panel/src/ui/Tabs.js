import { Link } from 'react-router-dom';
import { t } from './i18n';

/** Pages that belong together: `[address, English name]`. */
export const Tabs = ({ label, tabs, current }) => (
  <nav className="tabs" aria-label={label}>
    {tabs.map(([to, name]) => (
      <Link key={to} to={to} aria-current={to === current ? 'page' : undefined}>
        {t(name)}
      </Link>
    ))}
  </nav>
);
