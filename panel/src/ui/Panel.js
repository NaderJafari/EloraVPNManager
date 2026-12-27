import { createContext, useContext, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Form, Formik, useFormikContext } from 'formik';
import HttpService from 'components/httpService';
import { refreshAll } from './data';
import { errorText, fieldErrors } from './errors';
import { t } from './i18n';
import { Button, Note, notify } from './kit';
import { useLeave } from './leave';

/** The place beside the page where a form opens. Without a frame the form is drawn where it is. */
export const PanelSlot = createContext(null);

export const Panel = ({ title, note, busy, onClose, children }) => {
  const slot = useContext(PanelSlot);
  const box = useRef();
  useLeave(box);
  const id = useId();

  useEffect(() => {
    const before = document.activeElement;
    // without a field the panel itself takes the focus, so that Escape closes it
    (box.current.querySelector('input:not(:disabled), select, textarea') || box.current).focus();
    return () => before?.focus?.();
  }, []);

  // while it is being saved the page does not react: another form could send the same thing again
  useEffect(() => {
    if (!busy) return undefined;
    const stop = (event) => {
      // a question about what is being saved lies over the page
      if (box.current?.contains(event.target) || event.target.closest('dialog')) return;
      event.preventDefault();
      event.stopPropagation();
    };
    document.addEventListener('click', stop, true);
    return () => document.removeEventListener('click', stop, true);
  }, [busy]);

  const panel = (
    <aside
      ref={box}
      className="panel ui"
      role="dialog"
      tabIndex={-1}
      aria-labelledby={id}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onClose();
      }}
    >
      <header>
        <h1 id={id}>{title}</h1>
        <button type="button" className="close" aria-label={t('Close')} onClick={onClose}>
          ×
        </button>
      </header>
      {note && <Note>{note}</Note>}
      {children}
    </aside>
  );
  return slot ? createPortal(panel, slot) : panel;
};

/** Why a form was not saved: the reason of the server, or that fields are marked. */
export const FormProblem = () => {
  const { status, values, submitCount, isValid, isSubmitting } = useFormikContext();
  const text = useRef();
  // in a long form the wrong field may be far from the button
  useEffect(() => {
    if (submitCount && !isSubmitting)
      text.current?.closest('form')?.querySelector('[aria-invalid="true"]')?.focus();
  }, [submitCount, isSubmitting]);
  // the reason is about the values that were sent: it goes away when one of them changes
  const refused = useRef({});
  if (refused.current.status !== status) refused.current = { status, values };
  if (status && refused.current.values === values)
    return (
      <p className="error" role="alert" ref={text}>
        {status}
      </p>
    );
  return (
    submitCount > 0 &&
    !isValid && (
      <p className="error" ref={text}>
        {t('Check the marked fields.')}
      </p>
    )
  );
};

// Runs `save(values)`, then `done`, unless it answers false: the admin said no to a question.
// When the server refuses, its reason stays in the form.
const submitting = (save, done) => (values, form) => {
  form.setStatus('');
  return Promise.resolve(save(values))
    .then((saved) => saved === false || done(values, form))
    .catch((error) => {
      const errors = fieldErrors(error);
      const known = Object.keys(errors).filter((name) => name in values);
      if (known.length) {
        form.setTouched(Object.fromEntries(known.map((name) => [name, true])), false);
        form.setErrors(errors);
      }
      form.setStatus(errorText(error));
    });
};

/** A form that is a part of the page and stays there. With `clear` it is empty after saving. */
export const PageForm = ({ initial, schema, save, submit, clear, children }) => (
  <Formik
    enableReinitialize
    initialValues={initial}
    validationSchema={schema}
    onSubmit={submitting(save, (values, form) => form.resetForm(clear ? undefined : { values }))}
  >
    {(form) => (
      <Form noValidate>
        {typeof children === 'function' ? children(form) : children}
        <FormProblem />
        <div className="actions">
          <Button type="submit" kind="pri" busy={form.isSubmitting}>
            {submit || t('Save')}
          </Button>
        </div>
      </Form>
    )}
  </Formik>
);

/**
 * A form beside the page. `save(values)` returns a promise; when the server refuses, its reason
 * stays in the form, and what was typed too. `submit` is the text of the button, or gives it from
 * the values.
 */
export const FormPanel = ({
  title,
  note,
  initial,
  schema,
  validate,
  save,
  submit,
  bad,
  canSubmit = () => true,
  onClose,
  children
}) => (
  <Formik
    initialValues={initial}
    validationSchema={schema}
    validate={validate}
    onSubmit={submitting(save, () => onClose())}
  >
    {(form) => (
      // while it is being saved it stays open: closed, it would look stopped and be sent again
      <Panel
        title={title}
        note={note}
        busy={form.isSubmitting}
        onClose={() => form.isSubmitting || onClose()}
      >
        <Form noValidate>
          {typeof children === 'function' ? children(form) : children}
          <FormProblem />
          <div className="actions">
            <Button
              type="submit"
              kind={bad ? 'del' : 'pri'}
              busy={form.isSubmitting}
              disabled={!canSubmit(form.values)}
            >
              {(typeof submit === 'function' ? submit(form.values) : submit) || t('Save')}
            </Button>
            <Button disabled={form.isSubmitting} onClick={onClose}>
              {t('Cancel')}
            </Button>
          </div>
        </Form>
      </Panel>
    )}
  </Formik>
);

/** Saves what a form of one record holds: a new one, or the one its `id` names. */
export const saveRecord = (url, values, ...config) =>
  (values.id
    ? HttpService().put(`${url}/${values.id}`, values, ...config)
    : HttpService().post(url, values, ...config)
  ).then(() => {
    notify(t('Saved.'));
    refreshAll();
  });
