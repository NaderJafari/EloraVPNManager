import { Link } from 'react-router-dom';
import { num, when } from 'ui/format';
import { m, t } from 'ui/i18n';
import { Bar, Status, Two } from 'ui/kit';
import { segmentLabel } from './campaignFormat';

export const Progress = ({ campaign: { id, counts, total_recipients: total } }) => {
  const sent = counts?.sent ?? 0;
  const failed = counts?.failed ?? 0;
  return (
    <div>
      {t('{n} of {total}', { n: num(sent), total: num(total) })}
      <Bar percent={total ? (100 * sent) / total : 0} hot={false} />
      {failed > 0 && (
        <Link className="link bad small" to={`/notifications?campaign_id=${id}`}>
          {t('{n} failed', { n: num(failed) })}
        </Link>
      )}
    </div>
  );
};

export const campaignList = {
  path: '/campaigns',
  url: 'campaigns',
  name: 'campaigns',
  title: m('Campaigns'),
  noSearch: true, // the server only pages them, newest first
  open: ({ id }) => `/campaigns/${id}`,
  side: (campaign) => [
    <bdi key="name">{campaign.name}</bdi>,
    num(campaign.total_recipients),
    when(campaign.created_at),
    <Status key="status" value={campaign.status} />
  ],
  columns: [
    {
      head: m('Campaign'),
      cell: ({ name, segment, segment_days: days }) => (
        <Two sub={segmentLabel(segment, days)}>
          <bdi>{name}</bdi>
        </Two>
      )
    },
    { head: m('Created'), cell: (campaign) => when(campaign.created_at) },
    { head: m('Sent'), cell: (campaign) => <Progress campaign={campaign} /> },
    { head: m('Status'), cell: ({ status }) => <Status value={status} /> }
  ]
};
