import { useState } from 'react';
import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { List } from 'ui/List';
import { notificationList } from './list';
import NotificationForm from './NotificationForm';

const Notifications = () => {
  const [adding, setAdding] = useState(false);
  return (
    <div className="ui">
      <List
        list={notificationList}
        actions={
          <>
            <Button to="/campaigns/new">{t('Send campaign')}</Button>
            <Button kind="pri" onClick={() => setAdding(true)}>
              {t('New notification')}
            </Button>
          </>
        }
      />
      {adding && <NotificationForm onClose={() => setAdding(false)} />}
    </div>
  );
};

export default Notifications;
