import { m } from 'ui/i18n';
import { ListWithForm } from 'ui/List';
import { serviceList } from './list';
import ServiceForm from './ServiceForm';

const Services = () => (
  <ListWithForm list={serviceList} add={m('New service')} Form={ServiceForm} />
);

export default Services;
