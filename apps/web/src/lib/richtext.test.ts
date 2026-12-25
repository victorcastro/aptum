import { describe, expect, it } from 'vitest';

import { parse, toMarkdown, toPlain, type Run } from './richtext';

const BULLET = 'Cut **p95 latency** by *40%* with ***Redis*** caching.';

const run = (text: string, bold = false, italic = false): Run => ({ text, bold, italic });

const styled = (text: string) =>
  parse(text)
    .filter((item) => item.text.trim())
    .map((item) => [item.text.trim(), item.bold, item.italic]);

const perChar = (runs: Run[]) =>
  runs.flatMap((item) => [...item.text].map((char) => `${char}${+item.bold}${+item.italic}`));

describe('parse', () => {
  it('reads bold, italic and both', () => {
    expect(parse(BULLET)).toEqual([
      run('Cut '),
      run('p95 latency', true),
      run(' by '),
      run('40%', false, true),
      run(' with '),
      run('Redis', true, true),
      run(' caching.')
    ]);
  });

  it.each([
    [
      '**a *b* c**',
      [
        ['a', true, false],
        ['b', true, true],
        ['c', true, false]
      ]
    ],
    [
      '*a **b** c*',
      [
        ['a', false, true],
        ['b', true, true],
        ['c', false, true]
      ]
    ],
    [
      '***a** b*',
      [
        ['a', true, true],
        ['b', false, true]
      ]
    ],
    [
      '**a***b*',
      [
        ['a', true, false],
        ['b', false, true]
      ]
    ]
  ])('nests and splits markers in %s', (text, expected) => {
    expect(styled(text)).toEqual(expected);
  });

  it.each([
    '**open',
    'close**',
    '2 * 3 * 4',
    '** spaced **',
    'x ****y**** z',
    'a*',
    '[link](https://x.dev) <b>html</b> # h',
    '_under_ - list'
  ])('keeps %s as literal text', (text) => {
    expect(parse(text)).toEqual([run(text)]);
  });

  it('reads escapes as literal characters', () => {
    expect(parse('5 \\* 3 \\\\ done')).toEqual([run('5 * 3 \\ done')]);
    expect(parse('\\*\\*not bold\\*\\*')).toEqual([run('**not bold**')]);
  });

  it('keeps line breaks inside runs', () => {
    expect(parse('**a\nb**\nc')).toEqual([run('a\nb', true), run('\nc')]);
  });

  it('returns no runs for an empty string', () => {
    expect(parse('')).toEqual([]);
  });
});

describe('toPlain', () => {
  it('drops markers and resolves escapes', () => {
    expect(toPlain(BULLET)).toBe('Cut p95 latency by 40% with Redis caching.');
    expect(toPlain('**open')).toBe('**open');
    expect(toPlain('5 \\* 3')).toBe('5 * 3');
  });
});

describe('toMarkdown', () => {
  it.each([
    BULLET,
    '**a *b* c**',
    '***a** b*',
    '**open',
    '5 \\* 3 \\\\ x',
    'a **b. c** d.',
    'plain'
  ])('round-trips %s', (text) => {
    const again = toMarkdown(parse(text));
    expect(toPlain(again)).toBe(toPlain(text));
    expect(styled(again)).toEqual(styled(text));
  });

  it('escapes literal asterisks and backslashes', () => {
    expect(toMarkdown([run('2 * 3 \\ 4')])).toBe('2 \\* 3 \\\\ 4');
    expect(toMarkdown([run('**not bold**')])).toBe('\\*\\*not bold\\*\\*');
  });

  it('puts markers inside surrounding spaces', () => {
    expect(toMarkdown([run('a'), run(' b ', true), run('c')])).toBe('a **b** c');
  });

  it('encodes adjacent styles without runs of four or more asterisks', () => {
    expect(toMarkdown([run('a', true), run('b', true, true)])).toBe('**a*b***');
    expect(toMarkdown([run('a', true, true), run('b', true)])).toBe('***a*b**');
    expect(toMarkdown([run('a', false, true), run('b', true, true)])).toBe('*a**b***');
  });

  it('round-trips every sequence of up to four adjacent styles that markers can express', () => {
    const styles = [
      [false, false],
      [true, false],
      [false, true],
      [true, true]
    ] as const;
    const overlap = /1(3+)2|2(3+)1/;
    const sequences: number[][] = [];
    const grow = (sequence: number[]) => {
      if (sequence.length) sequences.push(sequence);
      if (sequence.length === 4) return;
      for (let style = 0; style < 4; style += 1) {
        if (sequence[sequence.length - 1] !== style) grow([...sequence, style]);
      }
    };
    grow([]);
    for (const sequence of sequences) {
      const runs = sequence.map((style, index) => run('abcd'[index], ...styles[style]));
      const markdown = toMarkdown(runs);
      expect(markdown).not.toMatch(/\*{4}/);
      expect(toPlain(markdown)).toBe('abcd'.slice(0, sequence.length));
      if (!overlap.test(sequence.join(''))) {
        expect(perChar(parse(markdown)), markdown).toEqual(perChar(runs));
      }
    }
  });
});
