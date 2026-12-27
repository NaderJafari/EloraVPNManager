import { useEffect, useReducer, useState } from 'react';
import HttpService from 'components/httpService';
import { NumberField, SelectField } from 'ui/fields';
import { num } from 'ui/format';
import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { daysValid, needsDays, segmentLabel, SEGMENTS } from '../campaignFormat';

const DEBOUNCE = 400;

export const audienceOf = ({ segment, segment_days: days }) => ({
  segment,
  segment_days: needsDays(segment) ? Number(days) : null
});

export const countAudience = (values) =>
  HttpService()
    .post('campaigns/preview_count', audienceOf(values))
    .then(({ data }) => data.count);

/** Who gets the campaign, and how many people that is now. */
export const Audience = ({ values }) => {
  const { segment, segment_days: days } = values;
  const [count, setCount] = useState({});
  const [tries, retry] = useReducer((n) => n + 1, 0);

  useEffect(() => {
    if (needsDays(segment) && !daysValid(days)) {
      setCount({});
      return undefined;
    }
    let isLast = true;
    setCount({ loading: true });
    const timer = setTimeout(
      () =>
        countAudience({ segment, segment_days: days })
          .then((people) => isLast && setCount({ people }))
          .catch(() => isLast && setCount({ failed: true })),
      DEBOUNCE
    );
    return () => {
      isLast = false;
      clearTimeout(timer);
    };
  }, [segment, days, tries]);

  return (
    <>
      <SelectField
        name="segment"
        label={t('Audience')}
        options={SEGMENTS.map(({ id }) => ({ id, name: segmentLabel(id, days) }))}
      />
      {needsDays(segment) && (
        <NumberField name="segment_days" label={t('Days')} hint={t('1 to 365')} required />
      )}
      <div className="context" role="status">
        <p>
          {count.loading && t('Counting…')}
          {count.people === 0 && t('No users match')}
          {count.people > 0 && (
            <>
              <strong>{t('{n} people', { n: num(count.people) })}</strong>{' '}
              {t('get this message now.')}
            </>
          )}
          {count.failed && (
            <>
              {t('Could not count')} <Button onClick={retry}>{t('Retry')}</Button>
            </>
          )}
        </p>
      </div>
    </>
  );
};
