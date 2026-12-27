import { t } from './i18n';
import { Segments } from './kit';
import Mark from './Mark';

const LANGUAGES = [
  { id: 'fa', name: 'فارسی' },
  { id: 'en', name: 'English' }
];

export const LanguageSwitch = ({ value, onChange }) => (
  <Segments label="زبان / Language" options={LANGUAGES} value={value} onChange={onChange} />
);

/** A page outside the panel: no menu, only the name and one box. */
const Gate = ({ wide, children, ...props }) => (
  <main className="gate ui" {...props}>
    <div className={wide ? 'box wide' : 'box'}>
      <div className="brand">
        <Mark />
        {t('Elora')}
      </div>
      {children}
    </div>
  </main>
);

export default Gate;
