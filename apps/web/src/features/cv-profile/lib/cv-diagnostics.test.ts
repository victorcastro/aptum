import { describe, expect, it } from 'vitest';

import { buildDiagnosticMock } from './cv-diagnostic-mock';
import { diagnoseCv } from './cv-diagnostics';

const now = new Date(2026, 9, 8);

describe('diagnoseCv on the mock', () => {
  const { profile, skillGroups } = buildDiagnosticMock(now);
  const diagnostics = diagnoseCv(profile, skillGroups, now);
  const codes = (section: string) =>
    diagnostics.filter((d) => d.section === section).map((d) => d.code);

  it('flags experience date problems', () => {
    expect(codes('experience')).toEqual(
      expect.arrayContaining([
        'overlap',
        'gap',
        'end-before-start',
        'current-with-end',
        'ended-without-end',
        'future-start',
        'invalid-start',
        'no-skills',
        'no-details'
      ])
    );
  });

  it('ignores inactive experiences', () => {
    expect(diagnostics.some((d) => d.item?.includes('Hidden role'))).toBe(false);
  });

  it('flags skill, language, certification and project problems', () => {
    expect(codes('skills')).toEqual(
      expect.arrayContaining(['duplicate', 'used-not-listed', 'never-used'])
    );
    expect(codes('languages')).toEqual(
      expect.arrayContaining(['no-level', 'unknown-level', 'duplicate', 'no-name'])
    );
    expect(codes('certifications')).toEqual(
      expect.arrayContaining(['expired', 'expiring-soon', 'expires-before-issue', 'unverifiable'])
    );
    expect(codes('projects')).toEqual(
      expect.arrayContaining(['no-description', 'end-before-start', 'end-without-start'])
    );
  });

  it('sorts errors first', () => {
    expect(diagnostics[0].severity).toBe('error');
  });
});

describe('diagnoseCv overlap rules', () => {
  const base = buildDiagnosticMock(now).profile;
  const role = (id: number, start: string, end: string | null) => ({
    ...base.experiences![0],
    id,
    start_date: start,
    end_date: end,
    is_current: false
  });

  it('allows back to back roles sharing a boundary month', () => {
    const profile = {
      ...base,
      experiences: [role(1, '2020-01', '2020-06'), role(2, '2020-06', '2021-01')]
    };
    const found = diagnoseCv(profile, [], now).filter((d) => d.code === 'overlap');
    expect(found).toHaveLength(0);
  });

  it('flags a real overlap once', () => {
    const profile = {
      ...base,
      experiences: [role(1, '2020-01', '2020-09'), role(2, '2020-06', '2021-01')]
    };
    const found = diagnoseCv(profile, [], now).filter((d) => d.code === 'overlap');
    expect(found).toHaveLength(1);
  });
});
