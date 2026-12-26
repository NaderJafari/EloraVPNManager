import { useSyncExternalStore } from 'react';
import panel from './fa.json';
import server from './fa-server.json';

const fa = { ...server, ...panel };

const KEY = 'elora_language';

const remembered = () => {
  const saved = localStorage.getItem(KEY);
  if (saved === 'fa' || saved === 'en') return saved;
  return /^fa/i.test(navigator.language || '') ? 'fa' : 'en';
};

let current = remembered();
const listeners = new Set();

const apply = () => {
  document.documentElement.lang = current;
  document.documentElement.dir = current === 'fa' ? 'rtl' : 'ltr';
};
apply();

export const language = () => current;

/** Remembered in the browser too: the sign-in page and the customer guide have no profile to ask. */
export const setLanguage = (next) => {
  if ((next !== 'fa' && next !== 'en') || next === current) return;
  current = next;
  localStorage.setItem(KEY, next);
  apply();
  listeners.forEach((listener) => listener());
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useLanguage = () => useSyncExternalStore(subscribe, language);

/** Ends the login but keeps the language of the browser. */
export const clearSession = () => {
  localStorage.clear();
  localStorage.setItem(KEY, current);
};

/** Keeps codes, phone numbers and signs in one piece, left to right, inside Persian text. */
export const ltr = (text) => (current === 'fa' ? `\u2066${text}\u2069` : String(text));

const isolated = (text) => (current === 'fa' ? `\u2068${text}\u2069` : String(text));

const NUMBER = /\d+(?:[.,]\d+)*/g;

const persianNumber = (number) => {
  const dots = number.split('.').length - 1;
  if (dots === 3) return number; // an IP address stays as it is typed
  return (dots > 1 ? number : number.replace(/,/g, '٬').replace('.', '٫')).replace(
    /\d/g,
    (digit) => '۰۱۲۳۴۵۶۷۸۹'[digit]
  );
};

/** Persian digits for reading. A text a person copies or types stays as it is. */
export const digits = (text) =>
  current === 'fa' ? String(text).replace(NUMBER, persianNumber) : String(text);

/**
 * The text in the language of the panel. The English text is the key; a word with two meanings
 * carries which one after a bar, as in `Paid|time`. Call it while drawing, never when a file loads.
 */
export const t = (text, values) => {
  if (!text) return text;
  const found = (current === 'fa' && fa[text]) || String(text).replace(/\|[a-z]+$/, '');
  if (!values) return found;
  return found.replace(/\{(\w+)\}/g, (all, name) => {
    if (!(name in values)) return all;
    const value = values[name];
    return typeof value === 'number' ? digits(value) : isolated(value);
  });
};

/** Marks a text of a constant for the translation test; `t` translates it when it is drawn. */
export const m = (text) => text;
