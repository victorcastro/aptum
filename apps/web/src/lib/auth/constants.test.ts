import { describe, expect, it } from 'vitest';

import { HOME_PATH, changePasswordPath, safeNextPath } from './constants';

describe('safeNextPath', () => {
  it.each(['/dashboard/settings?format=word', '/dashboard/cv?edit=skills#top'])(
    'keeps the same-origin path %s',
    (path) => expect(safeNextPath(path)).toBe(path)
  );

  it.each([
    null,
    '',
    'dashboard',
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example'
  ])('replaces %j with the home page', (path) => expect(safeNextPath(path)).toBe(HOME_PATH));

  it('carries the destination through the password screen', () => {
    expect(changePasswordPath('/dashboard/settings?format=word')).toBe(
      '/change-password?next=%2Fdashboard%2Fsettings%3Fformat%3Dword'
    );
  });
});
