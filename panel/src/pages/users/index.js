import { useState } from 'react';
import MessageForm from 'pages/notifications/MessageForm';
import { useGet } from 'ui/data';
import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { List } from 'ui/List';
import { userList } from './list';
import UserForm from './UserForm';

const Users = () => {
  const [open, setOpen] = useState(null);
  const counts = useGet('users/segments').data;
  const close = () => setOpen(null);
  return (
    <div className="ui">
      <List
        list={userList}
        counts={counts}
        actions={
          <>
            <Button onClick={() => setOpen('message')}>{t('Message several users')}</Button>
            <Button kind="pri" onClick={() => setOpen('new')}>
              {t('New user')}
            </Button>
          </>
        }
      />
      {open === 'new' && <UserForm onClose={close} />}
      {open === 'message' && <MessageForm onClose={close} />}
    </div>
  );
};

export default Users;
