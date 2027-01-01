import { describe, expect, it } from 'vitest';

import type { CVRead, ReviewFinding, ReviewSection } from '@/lib/api/generated/models';
import { cvFixture, experienceRead, findingFixture } from '@/test/fixtures';
import { partReview } from './part-review';

const job = experienceRead({
  id: 7,
  description: 'I sold bread.',
  functions: [{ id: 1, description: '**Closed** the  till' }]
});
const reviewed: CVRead = { ...cvFixture, summary: 'I sell things.', experiences: [job] };
const withJob = (changes: Partial<typeof job>): CVRead => ({
  ...reviewed,
  experiences: [{ ...job, ...changes }]
});
const note = (overrides: Partial<ReviewFinding>): ReviewFinding => ({
  ...findingFixture,
  source: 'ai',
  section: 'experience',
  entry_id: 7,
  field: 'functions',
  quote: 'Closed the till',
  ...overrides
});
const statusOf = (
  cv: CVRead,
  finding = note({}),
  part: Parameters<typeof partReview>[0] = { section: 'experience', entryId: 7 }
) =>
  partReview(part, {
    cv,
    analysis: { cv: reviewed, result: { findings: [finding] } },
    isReviewing: false
  }).status;

const during = (section: ReviewSection, entryId?: number) =>
  partReview(
    { section, entryId },
    { cv: { ...reviewed, projects: [] }, analysis: undefined, isReviewing: true }
  ).status;

describe('partReview', () => {
  it('flags only the part that the finding is about', () => {
    expect(statusOf(reviewed)).toBe('flagged');
    expect(statusOf(reviewed, note({}), { section: 'experience' })).toBe('idle');
    expect(statusOf(reviewed, note({}), { section: 'experience', entryId: 8 })).toBe('idle');
    expect(statusOf(reviewed, note({}), { section: 'summary' })).toBe('idle');
  });

  it('keeps the flag while the quoted text is still there', () => {
    const functions = [...job.functions!, { id: 2, description: 'Sold cakes' }];
    expect(statusOf(withJob({ functions }))).toBe('flagged');
    expect(statusOf(withJob({ description: 'New' }))).toBe('flagged');
  });

  it('says that the part changed when the quoted text is gone', () => {
    expect(statusOf(withJob({ functions: [{ id: 1, description: 'Balanced the till' }] }))).toBe(
      'changed'
    );
  });

  it('compares the whole section when the finding has no quote', () => {
    const finding = note({ section: 'skills', entry_id: null, field: 'skills', quote: null });
    const part = { section: 'skills' } as const;
    expect(statusOf(reviewed, finding, part)).toBe('flagged');
    const skills = [{ id: 1, skill: { id: 1, name: 'Sales', slug: 'sales' }, category: null }];
    expect(statusOf({ ...reviewed, skills }, finding, part)).toBe('changed');
  });

  it('does not flag an entry hidden from the CV', () => {
    expect(statusOf(withJob({ is_active: false }))).toBe('idle');
  });

  it('marks the sections with content while the AI reviews', () => {
    expect(during('summary')).toBe('reviewing');
    expect(during('experience')).toBe('reviewing');
    expect(during('experience', 7)).toBe('idle');
    expect(during('projects')).toBe('idle');
  });
});
