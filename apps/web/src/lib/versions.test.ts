import { expect, it } from 'vitest';

import { highestVersion, isNewerVersion } from './versions';

it('finds the highest version and ignores every other tag', () => {
  expect(highestVersion(['latest', '0.9.0', '0.10.0', '1.0.0-rc1', 'v2.0.0', '0.2.11'])).toBe(
    '0.10.0'
  );
  expect(highestVersion(['latest', 'dev'])).toBeNull();
});

it.each([
  ['0.2.0', '0.1.0', true],
  ['0.10.0', '0.9.9', true],
  ['1.0.0', '0.99.99', true],
  ['0.1.0', '0.1.0', false],
  ['0.1.0', '0.2.0', false],
  ['latest', '0.1.0', false],
  ['0.2.0', '', false]
])('%s is newer than "%s": %s', (candidate, installed, newer) => {
  expect(isNewerVersion(candidate, installed)).toBe(newer);
});
