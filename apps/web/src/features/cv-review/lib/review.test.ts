import { describe, expect, it } from 'vitest';

import type { ReviewAnalysisRead, ReviewFinding } from '@/lib/api/generated/models';
import { cvFixture, cvId, findingFixture, reviewFixture } from '@/test/fixtures';
import { contentKey, orderedFindings } from './review';

const rule = (id: string, overrides: Partial<ReviewFinding> = {}) => ({
  ...findingFixture,
  id,
  ...overrides
});
const fromAi = (id: string) => rule(id, { source: 'ai', category: null });

const analysis = (priorities: string[], findings: ReviewFinding[]): ReviewAnalysisRead => ({
  fit: 'high',
  summary: '',
  strengths: [],
  requirements: [],
  findings,
  priorities,
  review: reviewFixture,
  notices: [],
  failed_sections: []
});

const ids = (findings: ReviewFinding[]) => findings.map(({ id }) => id);

describe('orderedFindings', () => {
  it('keeps the order of the API and holds back the last ones', () => {
    const findings = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => rule(id));
    const { first, others } = orderedFindings({ ...reviewFixture, findings }, undefined);
    expect(ids(first)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(ids(others)).toEqual(['f', 'g']);
  });

  it('mixes rules and AI in the order of the priorities, with no limit of its own', () => {
    const { first, others } = orderedFindings(
      { ...reviewFixture, findings: [rule('r1'), rule('r2')] },
      analysis(['ai-2', 'r2', 'ai-1'], [fromAi('ai-1'), fromAi('ai-2'), fromAi('ai-3')])
    );
    expect(ids(first)).toEqual(['ai-2', 'r2', 'ai-1']);
    expect(ids(others)).toEqual(['r1', 'ai-3']);
  });

  it('drops the rules that are solved and puts a new error first', () => {
    const { first } = orderedFindings(
      { ...reviewFixture, findings: [rule('new', { severity: 'error' })] },
      analysis(['solved', 'ai-1'], [fromAi('ai-1')])
    );
    expect(ids(first)).toEqual(['new', 'ai-1']);
  });
});

describe('contentKey', () => {
  it('ignores the name of the CV and notices a change in its content', () => {
    const key = contentKey(cvFixture);
    expect(contentKey({ ...cvFixture, id: cvId(2), name: 'Copy', is_default: false })).toBe(key);
    expect(contentKey({ ...cvFixture, summary: 'New' })).not.toBe(key);
  });
});
