import { useState } from 'react';
import { refreshAll } from 'ui/data';
import { m, t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { List } from 'ui/List';
import { Tabs } from 'ui/Tabs';
import AdminForm from './AdminForm';
import { activityList, adminList } from './list';
import TemporaryPassword from './TemporaryPassword';

const TABS = [
  ['/admins', m('Admins')],
  ['/admins/activity', m('Activity')]
];
const AdminTabs = ({ current }) => (
  <Tabs label={t('Admins and activity')} tabs={TABS} current={current} />
);

export const AdminActivity = () => (
  <div className="ui">
    <List list={activityList} head={<AdminTabs current="/admins/activity" />} />
  </div>
);

const Admins = () => {
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState(null);
  return (
    <div className="ui">
      <List
        list={adminList}
        head={<AdminTabs current="/admins" />}
        actions={
          <Button kind="pri" onClick={() => setAdding(true)}>
            {t('Add an admin')}
          </Button>
        }
      />
      {adding && (
        <AdminForm
          onSaved={(result) => {
            setCreated(result);
            refreshAll();
          }}
          onClose={() => setAdding(false)}
        />
      )}
      {created && <TemporaryPassword result={created} onClose={() => setCreated(null)} />}
    </div>
  );
};

export default Admins;
