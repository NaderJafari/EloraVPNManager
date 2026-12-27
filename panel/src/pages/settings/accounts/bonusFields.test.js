import { optionalBonusNumber, toNullableInt } from './bonusFields';

describe('toNullableInt', () => {
  it('maps empty input to null', () => {
    expect(toNullableInt('')).toBeNull();
    expect(toNullableInt(null)).toBeNull();
    expect(toNullableInt(undefined)).toBeNull();
  });

  it('keeps zero and converts numeric strings', () => {
    expect(toNullableInt(0)).toBe(0);
    expect(toNullableInt('0')).toBe(0);
    expect(toNullableInt('500000')).toBe(500000);
  });
});

describe('optionalBonusNumber', () => {
  const percent = optionalBonusNumber(100);

  it('accepts empty, 0 and 100 for percent', async () => {
    await expect(percent.validate('')).resolves.toBeDefined();
    await expect(percent.validate(0)).resolves.toBe(0);
    await expect(percent.validate(100)).resolves.toBe(100);
  });

  it('rejects percent above 100 and below 0', async () => {
    await expect(percent.validate(101)).rejects.toThrow('This number is too large.');
    await expect(percent.validate(-1)).rejects.toThrow('Enter a whole number.');
  });

  it('rejects non-integer values', async () => {
    await expect(percent.validate(15.5)).rejects.toThrow('Enter a whole number.');
  });
});
