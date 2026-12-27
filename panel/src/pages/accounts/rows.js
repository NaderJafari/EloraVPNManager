import dayjs from 'dayjs';
import { timeLeft, usage } from 'ui/format';
import { t } from 'ui/i18n';
import { parseServerTime } from 'utils';

/** An account as one line of another record. */
export const accountRow = (account) => ({
  to: `/accounts/${account.id}`,
  title: <bdi>{account.email}</bdi>,
  right: usage(account),
  sub: account.service_title && <bdi>{account.service_title}</bdi>,
  subRight: account.enable ? timeLeft(account).text : t('Off')
});

const hasData = ({ data_limit: limit, used_traffic: used }) => !limit || (used || 0) < limit;

/**
 * The account with `count` more days, as the server stores it. One that has ended gets them from
 * now on, and is turned on again when it still has data.
 */
export const withMoreDays = (account, count, now = dayjs()) => {
  const end = parseServerTime(account.expired_at);
  const runs = end.isAfter(now);
  return {
    ...account,
    data_limit: account.data_limit ?? 0,
    expired_at: (runs ? end : now).add(count, 'day').toISOString(),
    enable: account.enable || (!runs && hasData(account))
  };
};
