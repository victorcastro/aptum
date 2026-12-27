import { describe, expect, it } from 'vitest';

import {
  answersRequest,
  descriptionError,
  descriptionWithAnswers,
  improvementRequest
} from './text-improvement';

const questions = [
  { id: 'q1', text: 'How many people did you train?', reason: '' },
  { id: 'q2', text: 'How many stores?', reason: '' },
  { id: 'q3', text: 'How often?', reason: '' }
];

describe('improvementRequest', () => {
  it('sends the current text only once when there is no description', () => {
    expect(improvementRequest('summary', 'en', '  ', { current: ['Shop **manager**.'] })).toEqual({
      kind: 'summary',
      language: 'en',
      description: 'Shop **manager**.',
      role: null,
      organization: null
    });
    expect(
      improvementRequest('responsibilities', 'en', '', { current: ['Sold bread', '', 'Baked'] })
    ).toMatchObject({ description: 'Sold bread\nBaked' });
  });

  it('sends the description and the current text apart', () => {
    expect(
      improvementRequest('project_description', 'es', ' Hice la web ', {
        current: ['Una web'],
        role: ' Panadería '
      })
    ).toEqual({
      kind: 'project_description',
      language: 'es',
      description: 'Hice la web',
      current_text: 'Una web',
      role: 'Panadería',
      organization: null
    });
  });

  it('sends the bullets as a list', () => {
    const request = improvementRequest('responsibilities', 'en', 'More', { current: ['a', ' b '] });
    expect(request.current_items).toEqual(['a', 'b']);
    expect(request.current_text).toBeUndefined();
  });

  it.each([
    ['a bullet over 300 characters', ['x'.repeat(301), 'b']],
    ['more than 15 bullets', Array.from({ length: 16 }, (_, index) => `item ${index}`)]
  ])('sends the list as text when it has %s', (_name, current) => {
    const request = improvementRequest('responsibilities', 'en', 'More', { current });
    expect(request.current_items).toBeUndefined();
    expect(request.current_text).toBe(current.join('\n'));
  });

  it('cuts what is over the limits of the API without breaking a character', () => {
    const request = improvementRequest('summary', 'en', 'More', {
      current: ['😀'.repeat(6001)],
      role: 'r'.repeat(300),
      organization: 'o'.repeat(300)
    });
    expect(request.current_text).toBe('😀'.repeat(6000));
    expect(request.role).toHaveLength(255);
    expect(request.organization).toHaveLength(255);
  });
});

describe('descriptionError', () => {
  it('asks for a description only when there is no usable text', () => {
    expect(descriptionError(' ', [''])).toMatch(/Write a few words/);
    expect(descriptionError('', ['text'])).toBeUndefined();
    expect(descriptionError('', ['x'.repeat(4001)])).toMatch(/very long/);
    expect(descriptionError('note', ['x'.repeat(4001)])).toBeUndefined();
    expect(descriptionError('x'.repeat(4000), [])).toBeUndefined();
    expect(descriptionError('x'.repeat(4001), [])).toMatch(/at most 4000/);
  });
});

describe('answers', () => {
  const answers = {
    q1: { text: ' 5 ', isUnknown: false },
    q2: { text: '3', isUnknown: true }
  };

  it('sends null for unknown and blank answers', () => {
    expect(answersRequest(questions, answers).answers).toEqual([
      { question_id: 'q1', answer: '5' },
      { question_id: 'q2', answer: null },
      { question_id: 'q3', answer: null }
    ]);
  });

  it('keeps the known answers in the description', () => {
    expect(descriptionWithAnswers('I led a shop', questions, answers)).toBe(
      'I led a shop\nHow many people did you train? 5'
    );
  });
});
