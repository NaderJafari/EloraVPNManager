import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import HttpService from 'components/httpService';
import { refreshAll, useGet } from 'ui/data';
import { Remove } from 'ui/Dialog';
import { days, id as numberOf, listed, num, when } from 'ui/format';
import { ltr, t } from 'ui/i18n';
import { Button, copyText, Facts, notify, notifyError } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import { codeLink, discountLabel, offerSummary, toFormValues } from './discountFormat';
import { codeOf, OfferState, usesOf } from './list';
import { CONDITIONS, useAllServices } from './OfferForm';

/** "10 to 20", "at least 10", "at most 20", or nothing when there is no limit. */
const range = (low, high) => {
  if (low !== null && high !== null)
    return t('{low} to {high}', { low: num(low), high: num(high) });
  if (low !== null) return t('at least {n}', { n: num(low) });
  return high === null ? null : t('at most {n}', { n: num(high) });
};

const Details = ({ offer }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const botAnswer = useGet('campaigns/invite/bot').data;
  const bot = botAnswer?.bot_user_name;
  const services = useAllServices();
  const url = `discounts/${offer.id}`;
  useTitle(offer.name);

  const pause = () => {
    setBusy(true);
    HttpService()
      .post(`${url}/${offer.active ? 'pause' : 'resume'}`)
      .then(() => {
        notify(offer.active ? t('The offer is paused.') : t('The offer is active.'));
        refreshAll();
      })
      .catch(notifyError)
      .finally(() => setBusy(false));
  };

  return (
    <>
      <Record
        title={<bdi>{offer.name}</bdi>}
        sub={<OfferState offer={offer} />}
        big={discountLabel(offer)}
        body={
          <>
            <p>{offerSummary(toFormValues(offer))}</p>
            {offer.code && botAnswer && !bot && (
              <p className="muted">
                {t('The bot name is not set, so there is no link of this code to copy.')}
              </p>
            )}
          </>
        }
        actions={
          <>
            <Button kind="pri" to={`/${url}/results`}>
              {t('Results')}
            </Button>
            <Button to={`/${url}/edit`}>{t('Edit')}</Button>
            <Button to="/discounts/new" state={{ from: offer, beside: true }}>
              {t('Duplicate')}
            </Button>
            {offer.code && (
              <Button
                disabled={!bot}
                onClick={() => copyText(codeLink(bot, offer.code), t('The link is copied.'))}
              >
                {t('Copy code link')}
              </Button>
            )}
            <Button busy={busy} onClick={pause}>
              {offer.active ? t('Pause') : t('Resume')}
            </Button>
            <Button kind="del" onClick={() => setOpen('delete')}>
              {t('Delete')}
            </Button>
          </>
        }
        sections={[
          [
            t('Results'),
            <Facts
              key="results"
              rows={[
                [t('Uses'), usesOf(offer)],
                [t('Sales (Toman)'), num(offer.sales)],
                [t('Cost (Toman)'), num(offer.cost)]
              ]}
            />
          ],
          [
            t('Offer'),
            <Facts
              key="offer"
              rows={[
                [t('Code'), codeOf(offer)],
                [t('Discount'), discountLabel(offer)],
                offer.max_discount && [t('Largest discount, Toman'), num(offer.max_discount)],
                offer.starts_at && [t('Starts'), when(offer.starts_at)],
                offer.ends_at && [t('Ends'), when(offer.ends_at)],
                offer.valid_days && [t('Each code works for'), days(offer.valid_days)],
                [
                  t('Services'),
                  offer.all_services
                    ? t('All services')
                    : listed(
                        ...offer.service_ids.map(
                          (id) => services.find((one) => one.id === id)?.name || numberOf(id)
                        )
                      )
                ],
                [
                  t("Added to the service's own discount"),
                  offer.stacks_with_service_discount ? t('Yes') : t('No')
                ],
                ...CONDITIONS.map(([low, high, name]) => {
                  const isFirst = high === 'max_purchases' && offer[high] === 0;
                  const text = isFirst ? t('First purchase only') : range(offer[low], offer[high]);
                  return text && [t(name), text];
                }),
                offer.channel && [t('Required channel'), ltr(`@${offer.channel}`)],
                offer.kind === 'shared' && [t('Uses per customer'), num(offer.max_uses_per_user)]
              ]}
            />
          ]
        ]}
      />
      {open === 'delete' && (
        <Remove name={offer.name} url={url} list="/discounts" onClose={() => setOpen(null)}>
          {t('An offer that was used cannot be deleted: pause it instead. This cannot be undone.')}
        </Remove>
      )}
    </>
  );
};

const Offer = () => {
  const offer = useGet(`discounts/${useParams().id}`);
  return (
    <div className="ui">
      <Loaded state={offer} missing={t('This offer does not exist')} back="/discounts">
        {(data) => <Details key={data.id} offer={data} />}
      </Loaded>
    </div>
  );
};

export default Offer;
