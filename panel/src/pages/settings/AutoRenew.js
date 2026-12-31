import HttpService from 'components/httpService';
import { refreshAll, useGet } from 'ui/data';
import { SelectField } from 'ui/fields';
import { t } from 'ui/i18n';
import { notify } from 'ui/kit';
import { PageForm } from 'ui/Panel';
import { Loaded } from 'ui/Record';

const save = (values) =>
  HttpService()
    .post('settings/bulk', { settings: values })
    .then(() => {
      notify(t('Saved.'));
      refreshAll();
    });

const AutoRenew = () => {
  const settings = useGet('settings');
  return (
    <Loaded state={settings}>
      {(list) => (
        <PageForm
          // as the server reads it: only 1 is on
          initial={{
            AUTO_RENEW_ENABLED:
              list.find(({ key }) => key === 'AUTO_RENEW_ENABLED')?.value === '1' ? 1 : 0
          }}
          save={save}
        >
          <SelectField
            name="AUTO_RENEW_ENABLED"
            label={t('Automatic renewal')}
            options={[
              { id: 0, name: t('Off') },
              { id: 1, name: t('On') }
            ]}
            hint={t(
              'Customers can let the bot buy their next package from their balance. A change works at once, without a restart.'
            )}
          />
        </PageForm>
      )}
    </Loaded>
  );
};

export default AutoRenew;
