import { useId } from 'react';
import { useField } from 'formik';
import { num } from 'ui/format';
import { t } from 'ui/i18n';
import { Button, Note } from 'ui/kit';
import { Field } from 'ui/fields';
import {
  ACTIONS,
  USE_CODE_ACTION,
  MAX_PER_ROW,
  buttonError,
  canAddButton,
  canAddRow
} from '../keyboardBuilder';

const EMPTY = { text: '', action: 'main_menu', serviceId: null, url: '' };

const swapped = (items, from, to) => {
  const next = items.slice();
  [next[from], next[to]] = [next[to], next[from]];
  return next;
};

const OneButton = ({ button, services, actions, onChange, children }) => {
  const id = useId();
  const error = buttonError(button);
  const pick = (action) => {
    const { unknown, ...rest } = button;
    onChange({
      ...rest,
      action,
      url: action === 'link' ? rest.url : '',
      serviceId: action === 'buy_service' ? rest.serviceId : null
    });
  };
  return (
    <div className="keyboard-button">
      <Field id={`${id}-text`} label={t('Button text')}>
        <input
          id={`${id}-text`}
          dir="auto"
          maxLength={64}
          value={button.text}
          onChange={({ target }) => onChange({ ...button, text: target.value })}
        />
      </Field>
      <Field id={`${id}-action`} label={t('Button action')}>
        <select
          id={`${id}-action`}
          value={button.unknown ? '' : button.action}
          onChange={({ target }) => pick(target.value)}
        >
          {button.unknown && (
            <option value="" disabled>
              {t('Unknown action, pick one')}
            </option>
          )}
          {actions.map(({ id: action, label }) => (
            <option key={action} value={action}>
              {t(label)}
            </option>
          ))}
        </select>
      </Field>
      {button.action === 'buy_service' && (
        <Field id={`${id}-service`} label={t('Service')}>
          <select
            id={`${id}-service`}
            value={button.serviceId ?? ''}
            onChange={({ target }) => onChange({ ...button, serviceId: Number(target.value) })}
          >
            <option value="" disabled>
              {t('Choose')}
            </option>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}, {num(service.price - (service.discount || 0))}
              </option>
            ))}
          </select>
        </Field>
      )}
      {button.action === 'link' && !button.unknown && (
        <Field id={`${id}-url`} label={t('Link')}>
          <input
            id={`${id}-url`}
            dir="ltr"
            inputMode="url"
            value={button.url}
            onChange={({ target }) => onChange({ ...button, url: target.value })}
          />
        </Field>
      )}
      {error && <p className="error">{t(error)}</p>}
      <div className="actions">{children}</div>
    </div>
  );
};

/** The rows of buttons under a message. */
export const ButtonsField = ({ name, services, hasOffer }) => {
  const [{ value: rows }, meta, helpers] = useField(name);
  // useField gives new helpers at each drawing, and `rows` is always the drawn value
  const set = (next) => helpers.setValue(next.filter((row) => row.length > 0));
  const setRow = (r, row) => set(rows.map((old, i) => (i === r ? row : old)));
  const actions = hasOffer ? [...ACTIONS, USE_CODE_ACTION] : ACTIONS;
  return (
    <>
      {rows.length === 0 && <p className="muted">{t('No buttons yet.')}</p>}
      {rows.map((row, r) => (
        <fieldset className="keyboard-row" key={r}>
          <legend>{t('Row {n}', { n: r + 1 })}</legend>
          {row.map((button, c) => (
            <OneButton
              key={c}
              {...{ button, services, actions }}
              onChange={(next) =>
                setRow(
                  r,
                  row.map((old, i) => (i === c ? next : old))
                )
              }
            >
              {row.length > 1 && (
                <>
                  <Button disabled={c === 0} onClick={() => setRow(r, swapped(row, c, c - 1))}>
                    {t('Move left')}
                  </Button>
                  <Button
                    disabled={c === row.length - 1}
                    onClick={() => setRow(r, swapped(row, c, c + 1))}
                  >
                    {t('Move right')}
                  </Button>
                </>
              )}
              <Button
                onClick={() =>
                  setRow(
                    r,
                    row.filter((_, i) => i !== c)
                  )
                }
              >
                {t('Remove button')}
              </Button>
            </OneButton>
          ))}
          <div className="actions">
            <Button
              disabled={!canAddButton(rows, r)}
              onClick={() => setRow(r, [...row, { ...EMPTY }])}
            >
              {t('Add a button')}
            </Button>
            {rows.length > 1 && (
              <>
                <Button disabled={r === 0} onClick={() => set(swapped(rows, r, r - 1))}>
                  {t('Move row up')}
                </Button>
                <Button
                  disabled={r === rows.length - 1}
                  onClick={() => set(swapped(rows, r, r + 1))}
                >
                  {t('Move row down')}
                </Button>
              </>
            )}
            {row.length >= MAX_PER_ROW && <span className="muted">{t('The row is full')}</span>}
          </div>
        </fieldset>
      ))}
      <div className="actions">
        <Button disabled={!canAddRow(rows)} onClick={() => set([...rows, [{ ...EMPTY }]])}>
          {t('Add a row')}
        </Button>
      </div>
      {rows.some((row) => row.some(({ unknown }) => unknown)) && (
        <Note red>
          {t('Some buttons use an action this page does not know. Pick a new one before sending.')}
        </Note>
      )}
      {meta.touched && typeof meta.error === 'string' && (
        <p className="error" role="alert">
          {t(meta.error)}
        </p>
      )}
    </>
  );
};
