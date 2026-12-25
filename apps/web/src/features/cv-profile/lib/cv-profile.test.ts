import { describe, expect, it } from 'vitest';

import type { ExperienceRead } from '@/lib/api/generated/models';
import { durationLabel, initials, sortExperiences, visibleRows } from './cv-profile';

const now = new Date(2026, 9, 3);

const experience = (id: number, start_date: string, is_current = false) =>
  ({ id, start_date, is_current }) as ExperienceRead;

describe('visibleRows', () => {
  it('drops rows hidden from the CV and keeps rows without the flag', () => {
    expect(
      visibleRows([{ id: 1, is_active: true }, { id: 2, is_active: false }, { id: 3 }]).map(
        (row) => row.id
      )
    ).toEqual([1, 3]);
    expect(visibleRows(undefined)).toEqual([]);
  });
});

describe('sortExperiences', () => {
  it('puts current roles first, then the most recent start', () => {
    const sorted = sortExperiences([
      experience(1, '2018-01'),
      experience(2, '2021-05'),
      experience(3, '2015-03', true)
    ]);
    expect(sorted.map((row) => row.id)).toEqual([3, 2, 1]);
  });
});

describe('durationLabel', () => {
  it('counts both months inclusively', () => {
    expect(durationLabel('2024-01', '2024-01', now)).toBe('1 mo');
    expect(durationLabel('2023-01', '2024-03', now)).toBe('1 yr 3 mos');
    expect(durationLabel('2022-01', '2023-12', now)).toBe('2 yrs');
  });

  it('runs an open end up to the current month', () => {
    expect(durationLabel('2026-08', null, now)).toBe('3 mos');
  });

  it('returns null for missing or inverted dates', () => {
    expect(durationLabel(null, null, now)).toBeNull();
    expect(durationLabel('2024-05', '2024-01', now)).toBeNull();
  });
});

describe('initials', () => {
  it('takes the first letter of the first two words', () => {
    expect(initials('jane  example smith')).toBe('JE');
    expect(initials('')).toBe('');
  });
});
