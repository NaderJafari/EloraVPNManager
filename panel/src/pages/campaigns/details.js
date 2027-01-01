import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import HttpService from 'components/httpService';
import { refreshAll, useGet } from 'ui/data';
import { Confirm } from 'ui/Dialog';
import { id as numberOf, num, when } from 'ui/format';
import { t } from 'ui/i18n';
import { Button, Facts, notify, Status } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import { REFRESH } from './index';
import { segmentLabel } from './campaignFormat';
import { Progress } from './list';
import Preview from './new/Preview';

const Details = ({ campaign }) => {
  const [canceling, setCanceling] = useState(false);
  const { id, counts, status } = campaign;
  const { sent = 0, pending = 0, failed = 0, canceled = 0, unreachable = 0 } = counts || {};
  const offerId = campaign.discount_offer_id;
  const offer = useGet(offerId ? `discounts/${offerId}` : null).data;
  useTitle(campaign.name);

  const cancel = () =>
    HttpService()
      .post(`campaigns/${id}/cancel`)
      .then(() => {
        notify(t('The campaign is canceled.'));
        refreshAll();
      });

  return (
    <>
      <Record
        title={<bdi>{campaign.name}</bdi>}
        sub={<Status value={status} />}
        body={
          <>
            <Progress campaign={campaign} />
            {status === 'sending' && (
              <p className="muted small">{t('Refreshed every 30 seconds while it is sending.')}</p>
            )}
          </>
        }
        actions={
          <>
            <Button to="/campaigns/new" state={{ from: campaign, beside: true }}>
              {t('Duplicate')}
            </Button>
            {pending > 0 && (
              <Button kind="del" onClick={() => setCanceling(true)}>
                {t('Cancel campaign')}
              </Button>
            )}
          </>
        }
        sections={[
          [
            t('Message'),
            <Preview
              key="message"
              message={campaign.message}
              photoUrl={campaign.photo_url}
              rows={campaign.keyboard || []}
              withName
            />
          ],
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('Audience'), segmentLabel(campaign.segment, campaign.segment_days)],
                [t('Recipients'), num(campaign.total_recipients)],
                [t('Sent'), num(sent)],
                [t('Waiting to be sent'), num(pending)],
                [t('Failed'), num(failed)],
                unreachable > 0 && [t('Failed: cannot be reached'), num(unreachable)],
                [t('Canceled'), num(canceled)],
                offerId && [
                  t('Discount offer'),
                  <Link key="offer" className="link" to={`/discounts/${offerId}`}>
                    <bdi>{offer?.name || numberOf(offerId)}</bdi>
                  </Link>
                ],
                [t('Created'), when(campaign.created_at)],
                [t('By'), <bdi key="by">{campaign.created_by}</bdi>]
              ]}
            />
          ]
        ]}
      />
      {canceling && (
        <Confirm
          title={t('Cancel “{name}”?', { name: campaign.name })}
          ok={t('Cancel campaign')}
          bad
          run={cancel}
          onClose={() => setCanceling(false)}
        >
          {t(
            '{pending} pending messages will not be sent. {sent} already delivered cannot be recalled.',
            { pending: num(pending), sent: num(sent) }
          )}
        </Confirm>
      )}
    </>
  );
};

const Campaign = () => {
  const [every, setEvery] = useState();
  const campaign = useGet(`campaigns/${useParams().id}`, undefined, { every });
  const status = campaign.data?.status;
  useEffect(() => setEvery(status === 'sending' ? REFRESH : undefined), [status]);
  return (
    <div className="ui">
      <Loaded state={campaign} missing={t('This campaign does not exist')} back="/campaigns">
        {(data) => <Details key={data.id} campaign={data} />}
      </Loaded>
    </div>
  );
};

export default Campaign;
