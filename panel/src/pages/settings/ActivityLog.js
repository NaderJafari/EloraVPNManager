import * as yup from 'yup';
import { saveActivitySettings } from 'services/activityService';
import { refreshAll, useGet } from 'ui/data';
import { NumberField } from 'ui/fields';
import { m, t } from 'ui/i18n';
import { notify } from 'ui/kit';
import { PageForm } from 'ui/Panel';
import { Loaded } from 'ui/Record';

const RANGE = m('Must be 0, or 7 to 3650.');
const days = yup
  .number()
  .typeError(RANGE)
  .required(RANGE)
  .test('range', RANGE, (value) => value === 0 || (value >= 7 && value <= 3650));
const schema = yup.object({ bot_days: days, event_days: days });

const save = (values) =>
  saveActivitySettings(values).then(() => {
    notify(t('Saved.'));
    refreshAll();
  });

const ActivityLog = () => {
  const settings = useGet('activity/settings');
  const hint = t('0 keeps them forever. Otherwise 7 to 3650.');
  return (
    <Loaded state={settings}>
      {({ bot_days, event_days }) => (
        <PageForm initial={{ bot_days, event_days }} schema={schema} save={save}>
          <p>
            {t(
              'Older entries are deleted every night at 03:30, Tehran time. Deleted entries cannot be restored.'
            )}
          </p>
          <NumberField name="bot_days" label={t('Keep bot activity (days)')} hint={hint} />
          <NumberField name="event_days" label={t('Keep business events (days)')} hint={hint} />
        </PageForm>
      )}
    </Loaded>
  );
};

export default ActivityLog;
