import { ListWithForm } from 'ui/List';
import { m } from 'ui/i18n';
import { zoneList } from './list';
import ZoneForm from './ZoneForm';

const Zones = () => <ListWithForm list={zoneList} add={m('New zone')} Form={ZoneForm} />;

export default Zones;
