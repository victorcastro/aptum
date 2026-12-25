import type { JSONContent } from '@tiptap/core';

import { parse, plainRun, toMarkdown, type Run } from '@/lib/richtext';

function textNode(run: Run): JSONContent {
  const marks = [
    ...(run.bold ? [{ type: 'bold' }] : []),
    ...(run.italic ? [{ type: 'italic' }] : [])
  ];
  return marks.length ? { type: 'text', text: run.text, marks } : { type: 'text', text: run.text };
}

function paragraph(runs: Run[]): JSONContent {
  const content = runs.filter((run) => run.text).map(textNode);
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
}

export function textToDoc(text: string, multiline: boolean): JSONContent {
  const runs = parse(multiline ? text : text.replace(/\r?\n/g, ' '));
  const lines: Run[][] = [[]];
  for (const run of runs) {
    run.text.split(/\r?\n/).forEach((piece, index) => {
      if (index > 0) lines.push([]);
      lines[lines.length - 1].push({ ...run, text: piece });
    });
  }
  return { type: 'doc', content: lines.map(paragraph) };
}

export function docRuns(doc: JSONContent): Run[] {
  const runs: Run[] = [];
  (doc.content ?? []).forEach((block, index) => {
    if (index > 0) runs.push(plainRun('\n'));
    for (const node of block.content ?? []) {
      if (node.type === 'hardBreak') runs.push(plainRun('\n'));
      if (node.type !== 'text' || !node.text) continue;
      const marks = new Set((node.marks ?? []).map((mark) => mark.type));
      runs.push({ text: node.text, bold: marks.has('bold'), italic: marks.has('italic') });
    }
  });
  return runs;
}

export function docToText(doc: JSONContent): string {
  return toMarkdown(docRuns(doc));
}

const signature = (runs: Run[]) =>
  runs
    .flatMap((run) =>
      [...run.text].map((char) => (/\s/.test(char) ? char : `${char}${+run.bold}${+run.italic}`))
    )
    .join('');

export function matchesText(doc: JSONContent, text: string): boolean {
  return signature(docRuns(doc)) === signature(parse(text));
}
