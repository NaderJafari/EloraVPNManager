import { num } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { Chip } from 'ui/kit';
import { discountLabel, offerState, statusLabel } from './discountFormat';

const TONES = { active: 'ok', scheduled: 'wait', paused: 'wait' };

export const OfferState = ({ offer }) => (
  <Chip tone={TONES[offerState(offer)]}>{statusLabel(offer)}</Chip>
);

export const codeOf = ({ kind, code }) => (kind === 'personal' ? t('Personal') : ltr(code || ''));

export const usesOf = ({ uses, max_uses: most }) =>
  most ? t('{n} of {total}', { n: num(uses), total: num(most) }) : num(uses);

export const discountList = {
  path: '/discounts',
  url: 'discounts',
  name: 'discounts',
  title: m('Discount Codes'),
  open: ({ id }) => `/discounts/${id}`,
  side: (offer) => [
    <bdi key="name">{offer.name}</bdi>,
    discountLabel(offer),
    codeOf(offer),
    <OfferState key="state" offer={offer} />
  ],
  columns: [
    { head: m('Name'), cell: ({ name }) => <bdi>{name}</bdi> },
    { head: m('Code'), cell: codeOf },
    { head: m('Discount'), num: true, cell: discountLabel },
    { head: m('Uses'), num: true, cell: usesOf },
    { head: m('Sales (Toman)'), num: true, cell: ({ sales }) => num(sales) },
    { head: m('Cost (Toman)'), num: true, cell: ({ cost }) => num(cost) },
    { head: m('Status'), cell: (offer) => <OfferState offer={offer} /> }
  ]
};
