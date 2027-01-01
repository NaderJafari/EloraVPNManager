import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import HttpService from 'components/httpService';
import { accountRow } from 'pages/accounts/rows';
import { sanitizeTelegramHtml } from 'pages/campaigns/telegramHtml';
import { userRow } from 'pages/search';
import { refreshAll, useGet } from 'ui/data';
import { Confirm } from 'ui/Dialog';
import { id as numberOf, num, when } from 'ui/format';
import { t } from 'ui/i18n';
import { Button, Facts, Row, Status } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import { typeName } from './list';
import NotificationForm, { ENGINES } from './NotificationForm';

const Details = ({ notification }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const user = useGet(notification.user_id ? `users/${notification.user_id}` : null).data;
  const account = user?.accounts?.find(({ id }) => id === notification.account_id);
  const engine = ENGINES.find(({ id }) => id === notification.engine)?.name;

  const remove = () =>
    HttpService()
      .delete(`notifications/${notification.id}`)
      .then(() => {
        navigate('/notifications');
        refreshAll();
      });

  return (
    <>
      <Record
        title={t('Notification {id}', { id: numberOf(notification.id) })}
        sub={<Status value={notification.status} />}
        body={
          <>
            <div
              dir="auto"
              className="bubble"
              dangerouslySetInnerHTML={{ __html: sanitizeTelegramHtml(notification.message || '') }}
            />
            {notification.photo_url && (
              <p>
                {t('Photo address')}: <bdi>{notification.photo_url}</bdi>
              </p>
            )}
          </>
        }
        actions={
          <>
            <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
            <Button kind="del" onClick={() => setOpen('delete')}>
              {t('Delete')}
            </Button>
          </>
        }
        sections={[
          user && [
            t('Linked|section'),
            <div key="linked">
              <Row {...userRow(user)} />
              {account && <Row {...accountRow(account)} />}
            </div>
          ],
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('Type'), typeName(notification.type)],
                [t('Approved'), notification.approve ? t('Yes') : t('No')],
                [t('Engine'), t(engine)],
                [t('Level'), num(notification.level)],
                notification.details && [
                  t('Details'),
                  <bdi key="details">{t(notification.details)}</bdi>
                ],
                [t('Created'), when(notification.created_at)],
                [t('Changed'), when(notification.modified_at)]
              ]}
            />
          ]
        ]}
      />
      {open === 'edit' && <NotificationForm notification={notification} onClose={close} />}
      {open === 'delete' && (
        <Confirm
          title={t('Delete notification {id}?', { id: numberOf(notification.id) })}
          ok={t('Delete')}
          bad
          run={remove}
          onClose={close}
        >
          {t('This cannot be undone.')}
        </Confirm>
      )}
    </>
  );
};

const Notification = () => {
  const { id } = useParams();
  const notification = useGet(`notifications/${id}`);
  useTitle(t('Notification {id}', { id: numberOf(id) }));
  return (
    <div className="ui">
      <Loaded
        state={notification}
        missing={t('This notification does not exist')}
        back="/notifications"
      >
        {(data) => <Details key={data.id} notification={data} />}
      </Loaded>
    </div>
  );
};

export default Notification;
