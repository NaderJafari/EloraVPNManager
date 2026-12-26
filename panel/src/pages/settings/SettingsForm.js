import HttpService from 'components/httpService';
import { refreshAll } from 'ui/data';
import { t } from 'ui/i18n';
import { notify } from 'ui/kit';
import { PageForm } from 'ui/Panel';

/**
 * Loads and saves only the settings in `names`, so that no tab overwrites another. A setting the
 * server does not have yet stays undefined and is not sent until it is filled in.
 */
const SettingsForm = ({ settings, names, schema, children }) => (
  <PageForm
    initial={Object.fromEntries(names.map((name) => [name, settings[name]]))}
    schema={schema}
    save={(values) =>
      HttpService()
        .post('settings/bulk', { settings: values })
        .then(() => {
          notify(t('Saved. Restart the server to use it.'));
          refreshAll();
        })
    }
  >
    {children}
  </PageForm>
);

export default SettingsForm;
