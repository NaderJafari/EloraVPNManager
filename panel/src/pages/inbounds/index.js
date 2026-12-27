import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { List } from 'ui/List';
import { inboundList } from './list';

/** Inbounds are added in the form of their host, which reads them from x-ui. */
const Inbounds = () => (
  <div className="ui">
    <List
      list={inboundList}
      actions={
        <Button kind="pri" to="/hosts">
          {t('Add inbounds')}
        </Button>
      }
    />
  </div>
);

export default Inbounds;
