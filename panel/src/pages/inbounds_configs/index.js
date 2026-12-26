import { m } from 'ui/i18n';
import { ListWithForm } from 'ui/List';
import ConfigForm from './ConfigForm';
import { configList } from './list';

const InboundConfigs = () => (
  <ListWithForm list={configList} add={m('New config')} Form={ConfigForm} />
);

export default InboundConfigs;
