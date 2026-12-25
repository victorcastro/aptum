import { describe, expect, it } from 'vitest';

import type { ProfileRead } from '@/lib/api/generated/models';
import { emptyProfileFixture } from '@/test/fixtures';
import { isEmptyCv } from './empty-cv';

describe('isEmptyCv', () => {
  it('ignores the name, which the installer fills in', () => {
    expect(isEmptyCv(emptyProfileFixture)).toBe(true);
    expect(isEmptyCv({ ...emptyProfileFixture, headline: ' ' })).toBe(true);
  });

  it.each<Partial<ProfileRead>>([
    { headline: 'Analyst' },
    { summary: 'Six years in retail.' },
    { contact_email: 'jane@example.com' },
    { phone: '+51 999 999 999' },
    { based_in: 'PE' },
    { links: [{ kind: 'github', label: 'GitHub', url: 'https://github.com/jane' }] },
    { skills: [{ id: 1, skill: { id: 9, name: 'Excel', slug: 'excel' }, category: null }] }
  ])('has data with %o', (data) => {
    expect(isEmptyCv({ ...emptyProfileFixture, ...data })).toBe(false);
  });

  it('counts hidden entries', () => {
    const languages = [
      {
        id: 1,
        language_code: 'es',
        language_name: 'Spanish',
        proficiency: 'Native',
        is_active: false
      }
    ];
    expect(isEmptyCv({ ...emptyProfileFixture, languages })).toBe(false);
  });
});
