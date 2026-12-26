import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import useMe from 'hooks/useMe';
import {
  createTelegramLink,
  removeTelegramLink,
  resetAdminPassword,
  updateAdmin
} from 'services/adminService';
import { loadMe } from 'store/action/me';
import { refreshAll, useGet } from 'ui/data';
import { Confirm, Dialog } from 'ui/Dialog';
import { listed, when } from 'ui/format';
import { ltr, t } from 'ui/i18n';
import { Button, Facts, notify, notifyError } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { AskPassword, TelegramLink } from 'ui/secrets';
import { useTitle } from 'ui/title';
import { activityText } from './activityText';
import AdminForm from './AdminForm';
import { AdminStatus, lastSignIn, nameOf, roleOf, telegramOf } from './list';
import TemporaryPassword from './TemporaryPassword';

const Details = ({ admin }) => {
  const me = useMe();
  const dispatch = useDispatch();
  const [open, setOpen] = useState(null);
  const [password, setPassword] = useState(null);
  const [link, setLink] = useState(null);
  const activity = useGet('admins/activity', { admin_id: admin.id, limit: 10 });
  const close = () => setOpen(null);
  const isSelf = admin.id === me.id;
  const name = admin.username;
  useTitle(nameOf(admin));

  const changed = () => {
    refreshAll();
    // the menu and My profile show the same details
    if (isSelf) dispatch(loadMe()).catch(() => {});
  };
  const saved = () => {
    notify(t('Saved.'));
    changed();
  };

  return (
    <>
      <Record
        title={<bdi>{nameOf(admin)}</bdi>}
        sub={
          <>
            {roleOf(admin)} <AdminStatus admin={admin} />
          </>
        }
        actions={
          <>
            <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
            {!isSelf && <Button onClick={() => setOpen('reset')}>{t('Reset password')}</Button>}
            {!admin.telegram_id && admin.enable && me.telegram_available && (
              <Button onClick={() => setOpen('link')}>{t('Telegram link')}</Button>
            )}
            {!admin.enable && (
              <Button
                onClick={() =>
                  updateAdmin(admin.id, { enable: true }).then(saved).catch(notifyError)
                }
              >
                {t('Enable')}
              </Button>
            )}
            {admin.telegram_id && (
              <Button kind="del" onClick={() => setOpen('unlink')}>
                {t('Unlink Telegram')}
              </Button>
            )}
            {admin.enable && !isSelf && (
              <Button kind="del" onClick={() => setOpen('disable')}>
                {t('Disable')}
              </Button>
            )}
          </>
        }
        sections={[
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('Username'), ltr(name)],
                admin.email_address && [t('Email'), ltr(admin.email_address)],
                admin.phone_number && [t('Phone'), ltr(admin.phone_number)],
                [t('Telegram'), telegramOf(admin)],
                [t('Last sign-in'), lastSignIn(admin)],
                [t('Created'), when(admin.created_at)]
              ]}
            />
          ],
          [
            t('Activity'),
            <Loaded key="activity" state={activity}>
              {({ activity: rows, total }) => (
                <>
                  {!rows.length && <p className="muted">{t('Nothing yet.')}</p>}
                  {rows.map((row) => (
                    <p key={row.id}>
                      <bdi>{activityText(row)}</bdi>
                      <br />
                      <span className="muted small">
                        {listed(when(row.created_at), row.ip && ltr(row.ip))}
                      </span>
                    </p>
                  ))}
                  {total > rows.length && (
                    <Link className="link" to={`/admins/activity?admin_id=${admin.id}`}>
                      {t('All activity of this admin')}
                    </Link>
                  )}
                </>
              )}
            </Loaded>
          ]
        ]}
      />
      {open === 'edit' && (
        <AdminForm admin={admin} isSelf={isSelf} onSaved={saved} onClose={close} />
      )}
      {open === 'reset' && (
        <AskPassword
          title={t('Reset the password of {name}', { name })}
          note={t(
            'Their old password stops working, they are signed out everywhere and their Telegram account is unlinked.'
          )}
          submit={t('Reset password')}
          run={(own) => resetAdminPassword(admin.id, own).then(setPassword).then(changed)}
          onClose={close}
        />
      )}
      {open === 'link' && (
        <AskPassword
          title={t('Link the Telegram of {name}', { name })}
          note={t(
            'You get a link to send to them. It gives them the rights of this admin in the bot.'
          )}
          submit={t('Create link')}
          run={(own) => createTelegramLink(own, admin.id).then(setLink)}
          onClose={close}
        />
      )}
      {open === 'unlink' && (
        <Confirm
          title={t('Unlink the Telegram of {name}?', { name })}
          ok={t('Unlink')}
          bad
          run={() => removeTelegramLink(admin.id).then(saved)}
          onClose={close}
        >
          {t('They get no more alerts from the bot and can no longer approve anything in it.')}
        </Confirm>
      )}
      {open === 'disable' && (
        <Confirm
          title={t('Disable {name}?', { name })}
          ok={t('Disable')}
          bad
          run={() => updateAdmin(admin.id, { enable: false }).then(saved)}
          onClose={close}
        >
          {t('They are signed out at once and can no longer use the panel or the bot.')}
        </Confirm>
      )}
      {password && <TemporaryPassword result={password} onClose={() => setPassword(null)} />}
      {link && (
        <Dialog title={t('Telegram link of {name}', { name })}>
          <TelegramLink link={link} paymentBotUrl={me.payment_bot_url} />
          <div className="actions">
            <Button
              kind="pri"
              onClick={() => {
                setLink(null);
                changed();
              }}
            >
              {t('Done')}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
};

const Admin = () => {
  const admin = useGet(`admins/${useParams().id}`);
  return (
    <div className="ui">
      <Loaded state={admin} missing={t('This admin does not exist')} back="/admins">
        {(data) => <Details key={data.id} admin={data} />}
      </Loaded>
    </div>
  );
};

export default Admin;
