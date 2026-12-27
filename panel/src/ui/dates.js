import dayjs from 'dayjs';
import Moment from 'moment-jalaali';
import { latinDigits } from 'utils/latinDigits';
import { preferences } from 'utils/preferences';

const DAY = 'YYYY-MM-DD';
const isJalali = () => preferences().date_format === 'jalali';

/** `1405/10/5` or `2026/12/26` as `2026-12-26`; null when it is not a day. */
export const readDay = (text) => {
  const found = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/.exec(latinDigits(text).trim());
  if (!found) return null;
  // both calendars are accepted: their years are six centuries apart
  const day =
    Number(found[1]) < 1700
      ? Moment(found.slice(1).join('/'), 'jYYYY/jM/jD')
      : Moment(found.slice(1).join('-'), 'YYYY-M-D', true);
  if (!day.isValid()) return null;
  // moment-jalaali moves the 31st of a short month to the next one
  if (Number(found[1]) < 1700 && day.jDate() !== Number(found[3])) return null;
  return day.format(DAY);
};

/** The month that holds `day`, in the calendar of the admin. */
export const monthOf = (day) => {
  const unit = isJalali() ? 'jMonth' : 'month';
  const first = Moment(day, DAY).startOf(unit);
  const count = isJalali()
    ? Moment.jDaysInMonth(first.jYear(), first.jMonth())
    : first.daysInMonth();
  const firstOfWeek = isJalali() ? 6 : 1; // Saturday, Monday
  return {
    year: isJalali() ? first.jYear() : first.year(),
    month: (isJalali() ? first.jMonth() : first.month()) + 1,
    calendar: isJalali() ? 'jalali' : 'gregorian',
    before: (first.day() - firstOfWeek + 7) % 7,
    days: Array.from({ length: count }, (_, i) => first.clone().add(i, 'day').format(DAY)),
    previous: first.clone().subtract(1, 'day').format(DAY),
    next: first.clone().add(count, 'day').format(DAY)
  };
};

export const weekdays = () => {
  const first = isJalali() ? 6 : 1;
  return Array.from({ length: 7 }, (_, i) => (first + i) % 7);
};

export const isDay = (value) => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value);
export const dayText = (value) => dayjs(value).format(DAY);
