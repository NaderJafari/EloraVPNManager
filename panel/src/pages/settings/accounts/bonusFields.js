import * as yup from 'yup';
import { m } from 'ui/i18n';

// Empty bonus inputs mean "no bonus": send null, not '' (the API rejects '').
export const toNullableInt = (value) =>
  value === '' || value === null || value === undefined ? null : Number(value);

// Optional whole number between 0 and max; '' is treated as empty (null).
export const optionalBonusNumber = (max) =>
  yup
    .number()
    .nullable()
    .transform((value, original) => (original === '' ? null : value))
    .typeError(m('Enter a whole number.'))
    .integer(m('Enter a whole number.'))
    .min(0, m('Enter a whole number.'))
    .max(max, m('This number is too large.'));
