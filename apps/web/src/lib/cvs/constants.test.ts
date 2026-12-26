import { describe, expect, it } from 'vitest';

import { cvId } from '@/test/fixtures';
import { isCvScoped } from './constants';

describe('isCvScoped', () => {
  it.each([
    '/cvs/current',
    '/cvs/current?fields=name',
    '/cvs/current/skills/grouped',
    '/cvs/current/export',
    '/cvs/current/export?template=basic',
    '/cvs/current/export/markdown',
    '/cvs/current/export/templates',
    '/cvs/current/export/settings',
    '/cvs/current/export/ats',
    '/cvs/current/export/ats/report'
  ])('names the CV of the tab in %s', (url) => {
    expect(isCvScoped(url)).toBe(true);
  });

  it.each([
    '/cvs',
    '/cvs?limit=5',
    `/cvs/${cvId(2)}`,
    `/cvs/${cvId(2)}/default`,
    '/cvs/currently',
    '/backup/export',
    '/skills',
    '/users/me/cvs/current'
  ])('leaves %s alone', (url) => {
    expect(isCvScoped(url)).toBe(false);
  });
});
