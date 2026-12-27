import { m } from 'ui/i18n';
import { ListWithForm } from 'ui/List';
import HostForm from './HostForm';
import { hostList } from './list';

const Hosts = () => <ListWithForm list={hostList} add={m('New host')} Form={HostForm} />;

export default Hosts;
