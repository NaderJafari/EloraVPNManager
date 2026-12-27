import { useId, useRef } from 'react';
import { useField } from 'formik';
import { num } from 'ui/format';
import { ltr, m, t } from 'ui/i18n';
import { Button } from 'ui/kit';
import { Field } from 'ui/fields';
import { wrapSelection } from '../telegramHtml';

const TOOLS = [
  { name: m('Bold'), open: '<b>', close: '</b>', code: 'KeyB' },
  { name: m('Italic'), open: '<i>', close: '</i>', code: 'KeyI' },
  { name: m('Underline'), open: '<u>', close: '</u>', code: 'KeyU' },
  { name: m('Spoiler'), open: '<tg-spoiler>', close: '</tg-spoiler>' },
  { name: m('Code'), open: '<code>', close: '</code>' }
];

/** The text of a Telegram message, with its formatting and the words that are filled in later. */
export const MessageField = ({ name, tokens, length, limit, area: outer }) => {
  const id = useId();
  const own = useRef();
  const area = outer || own;
  const [field, meta, helpers] = useField(name);
  const error = meta.touched && meta.error ? String(meta.error) : '';

  // the selection is put back once React has drawn the new text
  const replace = (text, start, end) => {
    helpers.setValue(text);
    requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(start, end);
    });
  };
  const format = ({ open, close }) => {
    const { selectionStart, selectionEnd } = area.current;
    const next = wrapSelection(field.value, selectionStart, selectionEnd, open, close);
    replace(next.text, next.start, next.end);
  };
  const insert = (token) => {
    const { selectionStart: start, selectionEnd: end } = area.current;
    const at = start + token.length;
    replace(field.value.slice(0, start) + token + field.value.slice(end), at, at);
  };
  const press = (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    // the place of the key: a Persian keyboard sends other letters
    const tool = TOOLS.find(({ code }) => code === event.code);
    if (!tool) return;
    event.preventDefault();
    format(tool);
  };

  return (
    <>
      <div className="actions" role="group" aria-label={t('Format')}>
        {TOOLS.map((tool) => (
          <Button key={tool.name} onClick={() => format(tool)}>
            {t(tool.name)}
          </Button>
        ))}
        {tokens.map((token) => (
          <Button key={token} onClick={() => insert(token)}>
            <bdi>{ltr(token)}</bdi>
          </Button>
        ))}
      </div>
      <Field
        id={id}
        label={t('Message')}
        required
        error={error}
        hint={
          <span className={length > limit ? 'bad' : undefined}>
            {t('{n} of {total} characters', { n: num(length), total: num(limit) })}
          </span>
        }
      >
        <textarea
          id={id}
          ref={area}
          rows={8}
          dir="auto"
          {...field}
          onKeyDown={press}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
        />
      </Field>
    </>
  );
};
