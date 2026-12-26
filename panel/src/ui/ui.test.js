import { setPreferences } from 'utils/preferences';
import { scaleOf } from './Chart';
import { monthOf, readDay } from './dates';
import { listed, num, plain } from './format';

afterEach(() => setPreferences(null));

test('a typed day is read in both calendars, and an impossible one is refused', () => {
  expect(readDay('1405/10/5')).toBe('2026-12-26');
  expect(readDay('۱۴۰۵/۱۰/۵')).toBe('2026-12-26');
  expect(readDay('2026-12-26')).toBe('2026-12-26');
  expect(readDay('1405/7/31')).toBeNull();
  expect(readDay('2026/02/30')).toBeNull();
  expect(readDay('soon')).toBeNull();
});

test('a month has its own length and first weekday in each calendar', () => {
  setPreferences({ date_format: 'jalali' });
  expect(monthOf('2026-12-26')).toMatchObject({ year: 1405, month: 10, before: 3 });
  expect(monthOf('2026-12-26').days).toHaveLength(30);
  setPreferences({ date_format: 'gregorian' });
  expect(monthOf('2026-12-26')).toMatchObject({ year: 2026, month: 12, before: 1 });
  expect(monthOf('2026-12-26').days).toHaveLength(31);
});

test('the axis of a chart ends at or above the highest value', () => {
  expect(scaleOf(0)).toEqual({ step: 1, top: 1 });
  expect(scaleOf(10)).toEqual({ step: 5, top: 10 });
  expect(scaleOf(0.3).top).toBeCloseTo(0.3);
  expect(scaleOf(101).top).toBe(150);
});

test('text for a line has no tags, and each part keeps its direction', () => {
  expect(plain('<b>a &lt;b&gt;</b> &amp;lt;')).toBe('a <b> &lt;');
  expect(listed('a', null, 'b')).toBe('\u2068a\u2069, \u2068b\u2069');
  expect(num(-0.2)).toBe('0');
});
