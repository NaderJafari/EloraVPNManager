import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import HttpService from 'components/httpService';
import { useGet } from 'ui/data';
import { Confirm } from 'ui/Dialog';
import { m, t } from 'ui/i18n';
import { Button, Loading, Note } from 'ui/kit';
import { Loaded } from 'ui/Record';
import { Tabs } from 'ui/Tabs';
import AccountsTab from './accounts';
import ActivityLog from './ActivityLog';
import AutoRenew from './AutoRenew';
import Basic from './Basic';
import Certificate from './Certificate';
import InviteFriends from './InviteFriends';
import Telegram from './Telegram';

const TABS = [
  ['/settings', m('Basic')],
  ['/settings?tab=commerce', m('Payment accounts')],
  ['/settings?tab=telegram', m('Telegram Bot')],
  ['/settings?tab=renewal', m('Automatic renewal')],
  ['/settings?tab=invite', m('Invite Friends')],
  ['/settings?tab=activity', m('Activity Log')],
  ['/settings?tab=ssl', m('SSL')]
];

// the server reads these only when it starts
const STORED = {
  '/settings': Basic,
  '/settings?tab=telegram': Telegram,
  '/settings?tab=ssl': Certificate
};

const RESTART_SECONDS = 60;

/** The server cannot say when it is back, so the button waits a minute. */
const Restart = () => {
  const [asking, setAsking] = useState(false);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!left) return undefined;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  const restart = () => {
    setLeft(RESTART_SECONDS);
    // it may stop before it answers
    HttpService()
      .post('restart')
      .catch(() => {});
  };

  return (
    <>
      <Button disabled={left > 0} onClick={() => setAsking(true)}>
        {left > 0 ? t('Restarting, {n} seconds', { n: left }) : t('Restart server')}
      </Button>
      {asking && (
        <Confirm
          title={t('Restart the server?')}
          ok={t('Restart')}
          bad
          run={restart}
          onClose={() => setAsking(false)}
        >
          {t('The panel and the bots stop for about a minute.')}
        </Confirm>
      )}
    </>
  );
};

const Stored = ({ Tab }) => {
  const settings = useGet('settings');
  const version = useGet('version');
  if (version.loading && !version.data) return <Loading />;
  return (
    <Loaded state={settings}>
      {(list) => (
        <Tab
          // the server stores an empty value as the word None
          settings={Object.fromEntries(
            list.map(({ key, value }) => [key, value === 'None' ? '' : value])
          )}
          inDocker={Boolean(version.data?.managed_by_docker)}
        />
      )}
    </Loaded>
  );
};

const Settings = () => {
  const [params] = useSearchParams();
  const wanted = `/settings?tab=${params.get('tab')}`;
  const current = TABS.some(([to]) => to === wanted) ? wanted : '/settings';
  const isInvite = current === '/settings?tab=invite';
  // once opened it stays, so that another tab does not drop unsaved changes
  const [inviteOpened, setInviteOpened] = useState(isInvite);
  if (isInvite && !inviteOpened) setInviteOpened(true);
  const Tab = STORED[current];

  return (
    <div className="ui">
      <h1>{t('Settings')}</h1>
      <Tabs label={t('Settings sections')} tabs={TABS} current={current} />
      {/* always there: its countdown goes on in another tab */}
      <div hidden={!Tab}>
        <Note>
          <div className="split">
            <span>
              {t('Save first, then restart the server: it reads these only when it starts.')}
            </span>
            <Restart />
          </div>
        </Note>
      </div>
      {Tab && (
        <div className="narrow" key={current}>
          <Stored Tab={Tab} />
        </div>
      )}
      {current === '/settings?tab=commerce' && <AccountsTab />}
      {current === '/settings?tab=renewal' && (
        <div className="narrow">
          <AutoRenew />
        </div>
      )}
      {current === '/settings?tab=activity' && (
        <div className="narrow">
          <ActivityLog />
        </div>
      )}
      {inviteOpened && (
        <div className="narrow" hidden={!isInvite}>
          <InviteFriends />
        </div>
      )}
    </div>
  );
};

export default Settings;
