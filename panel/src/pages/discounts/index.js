import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { List } from 'ui/List';
import { discountList } from './list';

const Discounts = () => (
  <div className="ui">
    <List
      list={discountList}
      actions={
        <Button kind="pri" to="/discounts/new">
          {t('New discount')}
        </Button>
      }
    />
  </div>
);

export default Discounts;
