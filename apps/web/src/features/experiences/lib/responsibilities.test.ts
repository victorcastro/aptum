import { describe, expect, it } from 'vitest';

import {
  MAX_RESPONSIBILITIES,
  MAX_RESPONSIBILITY_LENGTH,
  cleanResponsibilities,
  cleanResponsibility,
  pasteIntoRows
} from './responsibilities';

describe('cleanResponsibilities', () => {
  it('trims and drops empty items', () => {
    expect(cleanResponsibilities(['  Led a team ', '   ', '', 'Shipped'])).toEqual([
      'Led a team',
      'Shipped'
    ]);
  });

  it('returns [] when nothing remains', () => {
    expect(cleanResponsibilities(['', '  '])).toEqual([]);
  });

  it('strips list markers only when pasting', () => {
    expect(cleanResponsibility('- Built a front-end')).toBe('Built a front-end');
    expect(cleanResponsibility('* Built')).toBe('Built');
  });

  it('keeps bold and italic markers at the start of a line', () => {
    expect(cleanResponsibility('**Led** the team')).toBe('**Led** the team');
    expect(cleanResponsibility('- *Cut* costs')).toBe('*Cut* costs');
  });
});

describe('pasteIntoRows', () => {
  it('splits multi-line text into one row per line', () => {
    const result = pasteIntoRows(['a', ''], 1, '', '', '- one\n• two\r\n\nthree');
    expect(result.rows).toEqual(['a', 'one', 'two', 'three']);
    expect(result.focusIndex).toBe(3);
  });

  it('merges the text around the selection into the first and last lines', () => {
    const result = pasteIntoRows(['hello world'], 0, '**hello**', 'world', 'X\nY');
    expect(result.rows).toEqual(['**hello**X', 'Yworld']);
  });

  it('escapes asterisks in pasted plain text', () => {
    expect(pasteIntoRows([''], 0, '', '', '2 * 3\n**x**').rows).toEqual([
      '2 \\* 3',
      '\\*\\*x\\*\\*'
    ]);
  });

  it('cuts pasted lines to the character limit', () => {
    const long = 'x'.repeat(MAX_RESPONSIBILITY_LENGTH + 50);
    const result = pasteIntoRows([''], 0, '', '', `${long}\nshort`);
    expect(result.rows[0]).toHaveLength(MAX_RESPONSIBILITY_LENGTH);
  });

  it('never exceeds the row limit', () => {
    const lines = Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n');
    expect(pasteIntoRows([''], 0, '', '', lines).rows).toHaveLength(MAX_RESPONSIBILITIES);
  });
});
