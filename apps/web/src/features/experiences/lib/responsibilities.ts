import { plainRun, toMarkdown, toPlain } from '@/lib/richtext';

export const MAX_RESPONSIBILITIES = 15;
export const MAX_RESPONSIBILITY_LENGTH = 300;

const LEADING_MARKERS = /^(?:\s|[-•]|\*(?=\s))+/;

export function cleanResponsibility(line: string): string {
  return line.replace(LEADING_MARKERS, '').trim();
}

export function cleanResponsibilities(lines: readonly string[]): string[] {
  return lines.map((line) => line.trim()).filter(Boolean);
}

export function responsibilityLength(text: string): number {
  return toPlain(text).length;
}

interface PasteResult {
  rows: string[];
  focusIndex: number;
}

export function pasteIntoRows(
  rows: readonly string[],
  index: number,
  before: string,
  after: string,
  pasted: string
): PasteResult {
  const lines = pasted
    .split(/\r\n|\r|\n/)
    .map(cleanResponsibility)
    .filter(Boolean);

  if (lines.length === 0) return { rows: [...rows], focusIndex: index };

  const room = Math.max(MAX_RESPONSIBILITIES - (rows.length - 1), 1);
  const kept = lines
    .slice(0, room)
    .map((line) => toMarkdown([plainRun(line.slice(0, MAX_RESPONSIBILITY_LENGTH))]));
  kept[0] = before + kept[0];
  kept[kept.length - 1] += after;

  return {
    rows: [...rows.slice(0, index), ...kept, ...rows.slice(index + 1)],
    focusIndex: index + kept.length - 1
  };
}
