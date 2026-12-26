import { useCallback, useState } from 'react';
import { t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { List } from 'ui/List';
import { campaignList } from './list';

// Campaigns send about 60 messages a minute; the counts move while one is sending.
export const REFRESH = 30000;

const Campaigns = () => {
  const [sending, setSending] = useState(false);
  const look = useCallback((rows) => setSending(rows.some((row) => row.status === 'sending')), []);
  return (
    <div className="ui">
      <List
        list={campaignList}
        every={sending ? REFRESH : undefined}
        onRows={look}
        actions={
          <>
            <Button to="/campaigns/invite">{t('Invite campaign')}</Button>
            <Button kind="pri" to="/campaigns/new">
              {t('New campaign')}
            </Button>
          </>
        }
      />
    </div>
  );
};

export default Campaigns;
