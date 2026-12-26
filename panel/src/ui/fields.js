import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { useField, useFormikContext } from 'formik';
import { latinDigits } from 'utils/latinDigits';
import { fromPicked, fromPickedTime, showDay, toPicked } from 'utils/moments';
import { today } from 'utils/tehranDays';
import { dayText, isDay, monthOf, readDay, weekdays } from './dates';
import { digits, m, t } from './i18n';
import { Button } from './kit';

/** Label, control, hint and error of one field, joined for screen readers. */
export const Field = ({ id, label, required, hint, error, children }) => (
  <div className="field">
    <label htmlFor={id}>
      {label}
      {required && <span className="muted"> {t('required')}</span>}
    </label>
    {children}
    {hint && (
      <span className="hint" id={`${id}-hint`}>
        {hint}
      </span>
    )}
    {error && (
      <span className="error" id={`${id}-error`} role="alert">
        {t(error)}
      </span>
    )}
  </div>
);

const useShown = (name) => {
  const id = useId();
  const [field, meta, helpers] = useField(name);
  const error = meta.touched && meta.error ? String(meta.error) : '';
  return { id, field, helpers, error };
};

const described = (id, hint, error) => ({
  id,
  'aria-invalid': error ? true : undefined,
  'aria-describedby':
    [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
});

export const TextField = ({ name, label, hint, required, area, ...props }) => {
  const { id, field, error } = useShown(name);
  const Control = area ? 'textarea' : 'input';
  return (
    <Field {...{ id, label, required, hint, error }}>
      <Control
        dir="auto"
        autoComplete="off"
        {...props}
        {...field}
        value={field.value ?? ''}
        {...described(id, hint, error)}
      />
    </Field>
  );
};

export const PasswordField = ({ name, label, hint, ...props }) => {
  const { id, field, error } = useShown(name);
  const [shown, setShown] = useState(false);
  return (
    <Field {...{ id, label, hint, error }}>
      <span className="joined">
        <input
          dir="ltr"
          {...props}
          {...field}
          value={field.value ?? ''}
          type={shown ? 'text' : 'password'}
          {...described(id, hint, error)}
        />
        <Button onClick={() => setShown(!shown)} aria-pressed={shown}>
          {shown ? t('Hide') : t('Show')}
        </Button>
      </span>
    </Field>
  );
};

const grouped = (text) => text.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/**
 * A whole number: Persian digits and separators may be typed. The value is a number, or '' when it
 * is empty. `plain` leaves the separators out, for a port. With `decimal` it is the typed text, for a schema that reads numbers.
 */
export const NumberField = ({
  name,
  label,
  hint,
  required,
  decimal,
  signed,
  plain,
  onEdit,
  ...props
}) => {
  const { id, field, helpers, error } = useShown(name);
  const input = useRef();
  const fromEnd = useRef(null);
  const text = String(field.value ?? '');
  const shown = decimal || plain ? text : grouped(text);

  // the separators move the text: the caret stays at the same distance from its end
  useLayoutEffect(() => {
    if (fromEnd.current === null || document.activeElement !== input.current) return;
    const at = Math.max(0, shown.length - fromEnd.current);
    input.current.setSelectionRange(at, at);
    fromEnd.current = null;
  });

  const change = (event) => {
    const { value, selectionStart } = event.target;
    fromEnd.current = value.length - selectionStart;
    const latin = latinDigits(value).replace(/٫/g, '.');
    // pasted 200000.00 is 200,000 and not 20,000,000
    const typed = decimal ? latin : latin.replace(/\.\d{0,2}(?=\D*$)/, '');
    const minus = signed && /^\s*[-−]/.test(typed) ? '-' : '';
    const clean = typed.replace(decimal ? /[^\d.]/g : /\D/g, '');
    const next = decimal || !clean ? minus + clean : Number(minus + clean);
    helpers.setValue(next);
    onEdit?.(next);
  };

  return (
    <Field {...{ id, label, required, hint, error }}>
      <input
        dir="ltr"
        autoComplete="off"
        inputMode={decimal ? 'decimal' : 'numeric'}
        {...props}
        ref={input}
        name={name}
        value={shown}
        onChange={change}
        onBlur={field.onBlur}
        {...described(id, hint, error)}
      />
    </Field>
  );
};

/** `options` are `{ id, name }`; the chosen id keeps its type. Without a choice the value is null. */
export const SelectField = ({ name, label, hint, required, options, empty, onEdit, ...props }) => {
  const { id, field, helpers, error } = useShown(name);
  const change = (event) => {
    const option = options.find((item) => String(item.id) === event.target.value);
    helpers.setValue(option ? option.id : null);
    onEdit?.(option);
  };
  return (
    <Field {...{ id, label, required, hint, error }}>
      <select
        {...props}
        name={name}
        value={String(field.value ?? '')}
        onChange={change}
        onBlur={field.onBlur}
        {...described(id, hint, error)}
      >
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map((option) => (
          <option key={String(option.id)} value={String(option.id)}>
            {option.name}
          </option>
        ))}
      </select>
    </Field>
  );
};

export const CheckField = ({ name, label, hint, ...props }) => {
  const { id, field, error } = useShown(name);
  return (
    <>
      <label className="check" htmlFor={id}>
        <input
          type="checkbox"
          {...props}
          name={name}
          checked={Boolean(field.value)}
          onChange={field.onChange}
          onBlur={field.onBlur}
          {...described(id, hint, error)}
        />
        <span>
          {label}
          {hint && (
            <span className="hint" id={`${id}-hint`}>
              <br />
              {hint}
            </span>
          )}
        </span>
      </label>
      {error && (
        <span className="error" id={`${id}-error`} role="alert">
          {t(error)}
        </span>
      )}
    </>
  );
};

/** Several choices out of `options`, as an array of their ids. */
export const ManyField = ({ name, label, hint, required, options }) => {
  const { id, field, helpers, error } = useShown(name);
  const chosen = field.value || [];
  return (
    <fieldset className="field" aria-describedby={described(id, hint, error)['aria-describedby']}>
      <legend>
        {label}
        {required && <span className="muted"> {t('required')}</span>}
      </legend>
      {options.map((option) => (
        <label className="check" key={option.id}>
          <input
            type="checkbox"
            checked={chosen.includes(option.id)}
            onChange={({ target }) =>
              helpers.setValue(
                target.checked ? [...chosen, option.id] : chosen.filter((one) => one !== option.id)
              )
            }
          />
          <bdi>{option.name}</bdi>
        </label>
      ))}
      {hint && (
        <span className="hint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
      {error && (
        <span className="error" id={`${id}-error`} role="alert">
          {t(error)}
        </span>
      )}
    </fieldset>
  );
};

const MONTHS = {
  jalali: [
    m('Farvardin'),
    m('Ordibehesht'),
    m('Khordad'),
    m('Tir'),
    m('Mordad'),
    m('Shahrivar'),
    m('Mehr'),
    m('Aban'),
    m('Azar'),
    m('Dey'),
    m('Bahman'),
    m('Esfand')
  ],
  gregorian: [
    m('January'),
    m('February'),
    m('March'),
    m('April'),
    m('May'),
    m('June'),
    m('July'),
    m('August'),
    m('September'),
    m('October'),
    m('November'),
    m('December')
  ]
};
const WEEKDAYS = [m('Sun'), m('Mon'), m('Tue'), m('Wed'), m('Thu'), m('Fri'), m('Sat')];

const Calendar = ({ value, onPick }) => {
  const now = dayText(today());
  const [shown, setShown] = useState(value || now);
  const month = monthOf(shown);
  return (
    <div className="calendar">
      <header>
        <button
          type="button"
          aria-label={t('Previous month')}
          onClick={() => setShown(month.previous)}
        >
          {t('‹')}
        </button>
        <span aria-live="polite">
          {t(MONTHS[month.calendar][month.month - 1])} {digits(month.year)}
        </span>
        <button type="button" aria-label={t('Next month')} onClick={() => setShown(month.next)}>
          {t('›')}
        </button>
      </header>
      <div className="days">
        {weekdays().map((day) => (
          <span key={day} className="muted small">
            {t(WEEKDAYS[day])}
          </span>
        ))}
        {month.days.map((day, i) => (
          <button
            key={day}
            type="button"
            style={i ? undefined : { gridColumnStart: month.before + 1 }}
            className={day === now ? 'today' : undefined}
            aria-label={digits(showDay(day))}
            aria-pressed={day === value}
            onClick={() => onPick(day)}
          >
            {digits(i + 1)}
          </button>
        ))}
      </div>
    </div>
  );
};

/**
 * A day, typed or picked, in the calendar of the profile. The value is an instant in the admin's
 * zone; with `day` it is a day without a zone, for filters. With `time` the clock can be set too.
 */
export const DateField = ({ name, label, hint, required, day: wholeDay, time, disabled }) => {
  const { id, field, helpers, error } = useShown(name);
  const { registerField, unregisterField } = useFormikContext();
  const [typed, setTyped] = useState(null);
  const [open, setOpen] = useState(false);
  const wrong = useRef(false);

  const picked = !field.value || wholeDay ? null : toPicked(field.value);
  const value = wholeDay
    ? field.value && (isDay(field.value) ? field.value : dayText(field.value))
    : picked && dayText(picked);

  useEffect(() => {
    registerField(name, {
      validate: () => (wrong.current ? m('Write a date like the one in the example') : undefined)
    });
    return () => unregisterField(name);
  }, [name, registerField, unregisterField]);

  const set = (next) => {
    wrong.current = false;
    helpers.setValue(next && !wholeDay ? fromPicked(dayjs(next), field.value) : next);
  };

  const type = (text) => {
    setTyped(text);
    const next = readDay(text);
    if (next || !text.trim()) set(next || null);
    else {
      wrong.current = true;
      helpers.setValue(field.value);
    }
  };

  const blur = () => {
    if (!wrong.current) setTyped(null);
    helpers.setTouched(true);
  };

  return (
    <Field {...{ id, label, required, hint, error }}>
      <span className="joined">
        <input
          dir="ltr"
          autoComplete="off"
          inputMode="numeric"
          name={name}
          disabled={disabled}
          placeholder={showDay(dayText(today()))}
          value={typed ?? (value ? showDay(value) : '')}
          onChange={(event) => type(event.target.value)}
          onBlur={blur}
          {...described(id, hint, error)}
        />
        {time && (
          <input
            type="time"
            dir="ltr"
            aria-label={t('Time')}
            disabled={disabled || !picked}
            value={picked ? picked.format('HH:mm') : ''}
            onChange={({ target }) =>
              target.value &&
              helpers.setValue(fromPickedTime(dayjs(`${value}T${target.value}:00.000`)))
            }
          />
        )}
        <Button disabled={disabled} aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('Calendar')}
        </Button>
      </span>
      {open && (
        <Calendar
          value={value}
          onPick={(next) => {
            setTyped(null);
            set(next);
            setOpen(false);
          }}
        />
      )}
    </Field>
  );
};
