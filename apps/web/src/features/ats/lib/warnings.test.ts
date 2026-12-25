import { describe, expect, it } from 'vitest';

import { warningLink } from './warnings';

describe('warningLink', () => {
  it('links every section the API sends', () => {
    const cv = { href: '/dashboard/cv', label: 'Edit in your CV' };
    expect(
      warningLink({ section: 'experience', item: 'Backend Engineer - Contoso Bank (via Acme)' })
    ).toEqual(cv);
    expect(warningLink({ section: 'projects', item: 'Payments Gateway' })).toEqual(cv);
    expect(warningLink({ section: 'education', item: 'Example University' })).toEqual(cv);
    expect(warningLink({ section: 'summary', item: null })?.href).toBe('/dashboard/cv');
  });

  it('has no link for a section it does not know', () => {
    expect(warningLink({ section: 'skills', item: null })).toBeNull();
    expect(warningLink({ section: null, item: null })).toBeNull();
  });
});
