import { useState } from 'react';
import MessageForm from 'pages/notifications/MessageForm';
import { useGet } from 'ui/data';
import { t } from 'ui/i18n';
import { Amount, Button } from 'ui/kit';
import { List } from 'ui/List';
import { userList } from './list';
import SettleDebt, { SettleButton } from './SettleDebt';
import UserForm from './UserForm';

const Users = () => {
  const [open, setOpen] = useState(null);
  const counts = useGet('users/segments').data;
  const [debtor, setDebtor] = useState(null);
  const close = () => setOpen(null);
  const settle = (user) => {
    setDebtor(user);
    setOpen('settle');
  };
  const list = {
    ...userList,
    columns: userList.columns.map((column) =>
      column.head === 'Balance'
        ? {
            ...column,
            cell: (user) => (
              <>
                <Amount value={user.balance} />{' '}
                <SettleButton user={user} onClick={() => settle(user)} />
              </>
            )
          }
        : column
    )
  };
  return (
    <div className="ui">
      <List
        list={list}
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
      {open === 'settle' && <SettleDebt key={debtor.id} user={debtor} onClose={close} />}
      {open === 'message' && <MessageForm onClose={close} />}
    </div>
  );
};

export default Users;
