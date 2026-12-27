import fs from 'fs';
import path from 'path';
import fa from './fa.json';
import server from './fa-server.json';

const SRC = path.join(__dirname, '..');

const files = (folder) =>
  fs.readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const at = path.join(folder, entry.name);
    if (entry.isDirectory()) return files(at);
    return /\.js$/.test(at) && !/\.test\.js$/.test(at) ? [at] : [];
  });

// t('…') and m('…'); a text in a variable has to be marked with `m` where it is written
const TEXT = /(?<![\w.$])[tm]\(\s*(?:'((?:[^'\\]|\\.)+)'|"((?:[^"\\]|\\.)+)")/g;
const CHOICE = /(?<![\w.$])t\(\s*[^'"()]+\?\s*'([^']+)'\s*:\s*'([^']+)'/g;

export const usedTexts = () => {
  const texts = new Set();
  files(SRC).forEach((file) => {
    const code = fs.readFileSync(file, 'utf8');
    for (const [, single, double] of code.matchAll(TEXT))
      texts.add((single ?? double).replace(/\\(.)/g, '$1'));
    for (const [, yes, no] of code.matchAll(CHOICE)) texts.add(yes).add(no);
  });
  return texts;
};

const names = (text) => [...text.matchAll(/\{\w+\}/g)].map(([name]) => name).sort();

test('every text of the panel has a Persian one, and none is left over', () => {
  const used = usedTexts();
  const known = { ...server, ...fa };
  expect([...used].filter((text) => !known[text])).toEqual([]);
  expect(Object.keys(fa).filter((text) => !used.has(text))).toEqual([]);
});

test('a translation has the same values to fill in as its English text', () => {
  Object.entries({ ...server, ...fa }).forEach(([english, persian]) =>
    expect([english, names(persian)]).toEqual([english, names(english)])
  );
});
