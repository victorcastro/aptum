import { describe, expect, it } from 'vitest';

import type { ExperienceRead } from '@/lib/api/generated/models';
import { profileFixture } from '@/test/fixtures';
import { completenessChecks } from './completeness';

const experience = (
  start_date: string,
  end_date: string | null,
  is_current = false,
  is_active = true
) => ({ start_date, end_date, is_current, is_active }) as ExperienceRead;

describe('completenessChecks', () => {
  it('flags what the fixture profile is missing and says where to fix it', () => {
    const pending = completenessChecks(profileFixture).filter((check) => !check.done);
    expect(pending.map((check) => check.id)).toEqual([
      'summary',
      'linkedin',
      'experience',
      'experience-details',
      'education',
      'skills',
      'languages'
    ]);
    expect(pending.find((check) => check.id === 'skills')?.target).toBe('skills');
  });

  it('ignores experiences hidden from the CV', () => {
    const checks = completenessChecks({
      ...profileFixture,
      experiences: [{ ...experience('2020-01', null, true, false), description: 'x' }]
    });
    expect(checks.find((check) => check.id === 'experience')?.done).toBe(false);
  });
});
