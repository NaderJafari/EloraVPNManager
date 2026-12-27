import { Link } from 'react-router-dom';
import { id, plus, when } from 'ui/format';
import { t } from 'ui/i18n';
import { Button, Facts } from 'ui/kit';
import { fieldName } from 'ui/names';
import { Panel } from 'ui/Panel';
import { actorText, RESULTS, showValue } from './activityFormat';

const To = ({ page, number, children }) => (
  <Link className="link" to={`/${page}/${number}`}>
    <bdi>{children || id(number)}</bdi>
  </Link>
);

/** Everything the log keeps about one entry, with the values before and after a change. */
const Details = ({ row, label, onClose }) => {
  const { changed, also_changed: alsoChanged, ...others } = row.details || {};
  const more = Object.entries(others);
  return (
    <Panel title={label} onClose={onClose}>
      <p>
        <bdi>{row.summary}</bdi>
      </p>
      <Facts
        rows={[
          [t('When'), when(row.created_at)],
          [t('Result'), RESULTS[row.result] ? t(RESULTS[row.result][0]) : row.result],
          [t('Done by'), <bdi key="by">{actorText(row)}</bdi>],
          row.user_id && [
            t('Customer'),
            <To key="user" page="users" number={row.user_id}>
              {row.user_name}
            </To>
          ],
          row.telegram_id && [t('Telegram ID'), id(row.telegram_id)],
          row.order_id && [t('Order'), <To key="order" page="orders" number={row.order_id} />],
          row.payment_id && [
            t('Payment'),
            <To key="payment" page="payments" number={row.payment_id} />
          ],
          row.account_id && [
            t('Account'),
            <To key="account" page="accounts" number={row.account_id} />
          ],
          row.amount !== null && [t('Balance change'), `${plus(row.amount)} ${t('Toman')}`],
          [t('Entry'), <bdi key="entry">{`${id(row.id)}, ${row.action}`}</bdi>]
        ]}
      />
      {changed && (
        <table className="table" aria-label={t('Changes')}>
          <thead>
            <tr>
              <th scope="col">{t('Changed')}</th>
              <th scope="col">{t('Before')}</th>
              <th scope="col">{t('After')}</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(changed).map(([name, values]) => (
              <tr key={name}>
                <th scope="row">{fieldName(name)}</th>
                <td data-label={t('Before')}>
                  <bdi>{showValue(name, values[0])}</bdi>
                </td>
                <td data-label={t('After')}>
                  <bdi>{showValue(name, values[1])}</bdi>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {alsoChanged && (
        <>
          <h2>{t('Also changed, values not kept')}</h2>
          <ul>
            {alsoChanged.map((name) => (
              <li key={name}>{fieldName(name)}</li>
            ))}
          </ul>
        </>
      )}
      {more.length > 0 && (
        <>
          <h2>{t('More')}</h2>
          <Facts
            rows={more.map(([name, value]) => [
              fieldName(name),
              <bdi key={name}>{showValue(name, value)}</bdi>
            ])}
          />
        </>
      )}
      <div className="actions">
        <Button onClick={onClose}>{t('Close')}</Button>
      </div>
    </Panel>
  );
};

export default Details;
