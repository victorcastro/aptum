import { describe, expect, it } from 'vitest';

import { cvId } from '@/test/fixtures';
import { cvExportPath, cvIdFromPath, cvPath, parseCvId } from './paths';

describe('CV addresses', () => {
  it('finds the CV in its pages', () => {
    expect(cvIdFromPath(cvPath(cvId(1)))).toBe(cvId(1));
    expect(cvIdFromPath(cvExportPath(cvId(1)))).toBe(cvId(1));
  });

  it.each(['/dashboard/cv', '/dashboard/cv/7', '/dashboard/cvs', `/dashboard/other/${cvId(1)}`])(
    'finds none in %s',
    (path) => expect(cvIdFromPath(path)).toBeNull()
  );

  it('reads an id in capital letters as the same one', () => {
    const id = 'ABCDEF00-0000-4000-8000-000000000001';
    expect(parseCvId(id)).toBe(id.toLowerCase());
  });
});
