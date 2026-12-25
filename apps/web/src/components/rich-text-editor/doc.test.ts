import { describe, expect, it } from 'vitest';

import { parse, toPlain } from '@/lib/richtext';
import { docToText, matchesText, textToDoc } from './doc';

const CASES = [
  'Cut **p95 latency** by *40%* with ***Redis*** caching.',
  '**a *b* c**',
  '*a **b** c*',
  '***a** b*',
  '**a***b*',
  '**open',
  'close**',
  '2 * 3 * 4',
  '** spaced **',
  'x ****y**** z',
  'a*',
  '[link](https://x.dev) <b>html</b> # h',
  '5 \\* 3 \\\\ done',
  '\\*\\*not bold\\*\\*',
  'Line one\n**Line two**\n\nLine four'
];

const styled = (text: string) =>
  parse(text)
    .filter((run) => run.text.trim())
    .map((run) => [run.text.trim(), run.bold, run.italic]);

describe('textToDoc and docToText', () => {
  it.each(CASES)('keep the runs of %s', (text) => {
    const again = docToText(textToDoc(text, true));
    expect(toPlain(again)).toBe(toPlain(text));
    expect(styled(again)).toEqual(styled(text));
  });

  it('builds one paragraph per line with bold and italic marks', () => {
    expect(textToDoc('a **b**\n*c*', true)).toEqual({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'a ' },
            { type: 'text', text: 'b', marks: [{ type: 'bold' }] }
          ]
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'c', marks: [{ type: 'italic' }] }] }
      ]
    });
  });

  it('keeps a single line on one paragraph', () => {
    expect(textToDoc('a\nb', false).content).toHaveLength(1);
  });

  it('escapes literal asterisks typed in the editor', () => {
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: '2 * 3 \\ **x**' }] }]
    };
    expect(docToText(doc)).toBe('2 \\* 3 \\\\ \\*\\*x\\*\\*');
  });

  it('serializes hard breaks and paragraphs as line breaks', () => {
    const doc = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'a', marks: [{ type: 'bold' }] },
            { type: 'hardBreak' },
            { type: 'text', text: 'b' }
          ]
        },
        { type: 'paragraph', content: [{ type: 'text', text: 'c' }] }
      ]
    };
    expect(docToText(doc)).toBe('**a**\nb\nc');
  });

  it('tells when the stored text cannot carry the editor formatting', () => {
    const overlap = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'a', marks: [{ type: 'bold' }] },
            { type: 'text', text: 'b', marks: [{ type: 'bold' }, { type: 'italic' }] },
            { type: 'text', text: 'c', marks: [{ type: 'italic' }] }
          ]
        }
      ]
    };
    expect(matchesText(overlap, docToText(overlap))).toBe(false);
    expect(matchesText(textToDoc(CASES[0], true), CASES[0])).toBe(true);
  });
});
