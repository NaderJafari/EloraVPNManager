import { saveAutoMessage } from 'services/autoMessageService';
import { refreshAll, useGet } from 'ui/data';
import { NumberField, SelectField } from 'ui/fields';
import { t } from 'ui/i18n';
import { Button, Note, notify } from 'ui/kit';
import { FormPanel } from 'ui/Panel';
import { MessageField } from '../campaigns/new/MessageField';
import Preview from '../campaigns/new/Preview';
import { SendTest } from '../campaigns/new/SendTest';
import {
  CODE_TOKEN,
  KINDS,
  messageLength,
  messageProblems,
  sampleText,
  settingsProblems
} from './autoMessageFormat';

// the texts of the bot, as the customer sees them
const RENEW_LABEL = '🔄 تمدید با کد تخفیف';
const USE_LABEL = '🎟 استفاده از کد تخفیف';

const EditForm = ({ card, onClose }) => {
  const { kind } = card;
  const { title, renewOnly } = KINDS[kind];
  const usable = useGet('discounts/usable');
  const offers = (usable.data?.discounts || []).filter((offer) => offer.kind === 'personal');
  // an offer that can no longer be chosen stays until the admin picks another one
  const isOld =
    usable.data && card.offer_id !== null && !offers.some(({ id }) => id === card.offer_id);
  const options = [
    ...(isOld
      ? [
          {
            id: card.offer_id,
            name: t('{name} (no longer available)', { name: card.offer_name || '' })
          }
        ]
      : []),
    ...offers
  ];

  const check = (values) => {
    const problems = messageProblems(kind, values.message);
    return {
      ...settingsProblems(kind, values),
      ...(problems.length && { message: problems.join('. ') })
    };
  };

  const save = (values) =>
    saveAutoMessage(kind, { enabled: card.enabled, ...values }).then(() => {
      notify(t('Saved.'));
      refreshAll();
    });

  return (
    <FormPanel
      title={t('Edit “{name}”', { name: t(title) })}
      initial={{
        offer_id: card.offer_id,
        days: card.days,
        repeat_days: kind === 'win_back' ? card.repeat_days ?? 90 : null,
        daily_limit: card.daily_limit,
        message: card.message
      }}
      validate={check}
      save={save}
      onClose={onClose}
    >
      {({ values }) => {
        const { visible, limit } = messageLength(values.message);
        return (
          <>
            {usable.failed && !usable.data && (
              <Note red>
                {t('The discount offers could not be loaded.')}{' '}
                <Button onClick={usable.reload}>{t('Retry')}</Button>
              </Note>
            )}
            <SelectField
              name="offer_id"
              label={t('Offer')}
              empty={t('None')}
              options={options}
              disabled={!usable.data}
              hint={
                usable.data && !offers.length
                  ? t(
                      'No personal offer can be used right now. Create or resume one under Discount Codes.'
                    )
                  : t('Each customer gets their own code from this offer.')
              }
            />
            <NumberField
              name="days"
              label={t('Days')}
              hint={t('The number of matching customers changes after you save')}
              required
            />
            {kind === 'win_back' && (
              <NumberField name="repeat_days" label={t('Repeat after, days')} required />
            )}
            <NumberField name="daily_limit" label={t('Daily limit')} required />
            <MessageField
              name="message"
              tokens={[
                '{first_name}',
                CODE_TOKEN,
                ...(renewOnly ? ['{service_name}', '{days_left}'] : [])
              ]}
              length={visible}
              limit={limit}
            />
            <h2>{t('Preview')}</h2>
            <Preview
              message={sampleText(kind, values.message, Math.max(values.days || 0, 1))}
              rows={[[{ text: renewOnly ? RENEW_LABEL : USE_LABEL }]]}
              withName
            />
            <SendTest
              url={`auto-messages/${kind}/test`}
              body={{ message: values.message, offer_id: values.offer_id }}
              disabled={Object.keys(check(values)).length > 0}
            />
          </>
        );
      }}
    </FormPanel>
  );
};

export default EditForm;
