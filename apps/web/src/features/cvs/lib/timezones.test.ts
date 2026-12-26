import { describe, expect, it } from 'vitest';

import { TIMEZONE_OPTIONS, suggestedTimezone, timezoneOptions } from './timezones';

describe('suggestedTimezone', () => {
  it.each([
    ['ES', 'CET'],
    ['PE', 'PET'],
    ['GB', 'GMT'],
    ['US', null],
    ['BR', null],
    [null, null],
    ['', null]
  ])('%j -> %j', (country, expected) => {
    expect(suggestedTimezone(country)).toBe(expected);
  });

  it('only suggests labels from the option list', () => {
    const values = new Set(TIMEZONE_OPTIONS.map((option) => option.value));
    for (const code of ['GB', 'PT', 'ES', 'GR', 'AE', 'IN', 'SG', 'CN', 'JP', 'NZ', 'CO', 'PE']) {
      expect(values.has(suggestedTimezone(code)!)).toBe(true);
    }
  });

  it('fits the 16 characters the API accepts', () => {
    expect(TIMEZONE_OPTIONS.every((option) => option.value.length <= 16)).toBe(true);
  });
});

describe('timezoneOptions', () => {
  it('lists the suggestion first and marks it', () => {
    const [first] = timezoneOptions(null, 'CET');
    expect(first).toMatchObject({
      value: 'CET',
      label: 'CET — Central Europe (suggested)'
    });
  });

  it('keeps the list order without a suggestion', () => {
    expect(timezoneOptions(null, null)).toEqual(TIMEZONE_OPTIONS);
  });

  it('keeps a saved label that is not on the list', () => {
    expect(timezoneOptions('UTC+3', null)[0]).toMatchObject({ value: 'UTC+3', label: 'UTC+3' });
  });
});
