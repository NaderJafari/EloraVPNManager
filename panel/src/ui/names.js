import { t } from './i18n';

/** The name of a field the server sent, such as `card_number`. Their Persian is in fa-server.json. */
export const fieldName = (name) => {
  const words = String(name).replace(/_/g, ' ').toLowerCase();
  return t(words.charAt(0).toUpperCase() + words.slice(1));
};
