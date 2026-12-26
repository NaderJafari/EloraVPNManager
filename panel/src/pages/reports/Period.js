import { useState } from 'react';
import { Form, Formik } from 'formik';
import { useGet } from 'ui/data';
import { DateField } from 'ui/fields';
import { t } from 'ui/i18n';
import { Button, Failed, Loading } from 'ui/kit';
import { periodParams } from './periodUtils';

/**
 * From and To, and under them what `url` answers for that period. `actions(data, period)` are the
 * buttons beside Show.
 */
const Period = ({ url, initial, actions, children }) => {
  const [period, setPeriod] = useState(initial);
  const { data, failed, loading, reload } = useGet(url, periodParams(period));
  const show = (values) => {
    // the same days again: read them again
    if (JSON.stringify(values) === JSON.stringify(period)) reload();
    else setPeriod(values);
  };
  return (
    <>
      <Formik initialValues={initial} onSubmit={show}>
        <Form className="filters" noValidate>
          <DateField day name="start_date" label={t('From')} />
          <DateField day name="end_date" label={t('To, included')} />
          <Button type="submit" kind="pri" busy={loading}>
            {t('Show')}
          </Button>
          {data && actions?.(data, period)}
        </Form>
      </Formik>
      {failed && <Failed onRetry={reload}>{t('The figures could not be loaded.')}</Failed>}
      {!failed && !data && <Loading />}
      {!failed && data && children(data)}
    </>
  );
};

export default Period;
