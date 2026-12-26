import { m } from 'ui/i18n';
import { ListWithForm } from 'ui/List';
import InboundForm from './InboundForm';
import { inboundList } from './list';

const Inbounds = () => (
  <ListWithForm list={inboundList} add={m('New inbound')} Form={InboundForm} />
);

export default Inbounds;
