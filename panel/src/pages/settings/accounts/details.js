import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useGet } from 'ui/data';
import { Remove } from 'ui/Dialog';
import { id, num, toman, when } from 'ui/format';
import { ltr, t } from 'ui/i18n';
import { Button, copyText, Facts, OnOff } from 'ui/kit';
import { Loaded, Record } from 'ui/Record';
import { useTitle } from 'ui/title';
import BankForm from './BankForm';
import { cardOf, ownerOf } from './list';

const Details = ({ account }) => {
  const [open, setOpen] = useState(null);
  const close = () => setOpen(null);
  const name = account.bank_name || ownerOf(account);
  const hasBonus = account.bonus_percent > 0 && account.bonus_threshold !== null;
  useTitle(name);
  return (
    <>
      <Record
        title={<bdi>{name}</bdi>}
        sub={<OnOff on={account.enable} />}
        actions={
          <>
            <Button onClick={() => setOpen('edit')}>{t('Edit')}</Button>
            <Button onClick={() => copyText(account.card_number, t('Copied.'))}>
              {t('Copy card number')}
            </Button>
            <Button to={`/payments?payment_account_id=${account.id}`}>{t('Payments')}</Button>
            <Button kind="del" onClick={() => setOpen('delete')}>
              {t('Delete')}
            </Button>
          </>
        }
        sections={[
          [
            t('Details'),
            <Facts
              key="details"
              rows={[
                [t('Owner'), <bdi key="owner">{ownerOf(account) || '—'}</bdi>],
                [t('Card number'), cardOf(account.card_number)],
                [t('Account number'), ltr(account.account_number || '—')],
                account.shaba && [t('Shaba number'), ltr(account.shaba)],
                account.user_id && [
                  t('Customer'),
                  <Link key="user" className="link" to={`/users/${account.user_id}`}>
                    {id(account.user_id)}
                  </Link>
                ],
                [
                  t('Top-up bonus'),
                  hasBonus
                    ? t('{percent}% above {amount}', {
                        percent: num(account.bonus_percent),
                        amount: toman(account.bonus_threshold)
                      })
                    : t('None')
                ],
                [t('Changed'), when(account.modified_at)]
              ]}
            />
          ],
          [
            t('Limits for the bot'),
            <Facts
              key="limits"
              rows={[
                [
                  t('For customers who have paid at least, Toman'),
                  num(account.min_payment_for_bot)
                ],
                [t('Most payments a day'), num(account.max_daily_transactions)],
                [t('Least amount of a payment, Toman'), num(account.min_payment_amount)],
                [t('Most money a day, Toman'), num(account.max_daily_amount)]
              ]}
            />
          ],
          account.payment_notice && [
            t('Notice for the customer'),
            <p key="notice" dir="auto">
              {account.payment_notice}
            </p>
          ]
        ]}
      />
      {open === 'edit' && <BankForm account={account} onClose={close} />}
      {open === 'delete' && (
        <Remove
          name={name}
          url={`payment-accounts/${account.id}`}
          list="/settings?tab=commerce"
          onClose={close}
        >
          {t(
            'An account that has payments cannot be deleted: turn it off instead. This cannot be undone.'
          )}
        </Remove>
      )}
    </>
  );
};

const PaymentAccount = () => {
  const account = useGet(`payment-accounts/${useParams().id}`);
  return (
    <div className="ui">
      <Loaded
        state={account}
        missing={t('This payment account does not exist')}
        back="/settings?tab=commerce"
      >
        {(data) => <Details key={data.id} account={data} />}
      </Loaded>
    </div>
  );
};

export default PaymentAccount;
