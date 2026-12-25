export interface Run {
  text: string;
  bold: boolean;
  italic: boolean;
}

export const plainRun = (text: string): Run => ({ text, bold: false, italic: false });

type Token = string | number;

interface Delim {
  index: number;
  count: number;
  canOpen: boolean;
  canClose: boolean;
}

const isSpace = (char: string) => /\s/.test(char);

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let buffer = '';
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (char === '\\' && i + 1 < text.length && (text[i + 1] === '*' || text[i + 1] === '\\')) {
      buffer += text[i + 1];
      i += 2;
      continue;
    }
    if (char === '*') {
      let end = i;
      while (end < text.length && text[end] === '*') end += 1;
      if (buffer) {
        tokens.push(buffer);
        buffer = '';
      }
      tokens.push(end - i);
      i = end;
      continue;
    }
    buffer += char;
    i += 1;
  }
  if (buffer) tokens.push(buffer);
  return tokens;
}

function neighborChar(tokens: Token[], index: number, step: number): string | null {
  const chunk = tokens[index + step];
  if (typeof chunk !== 'string') return null;
  return step > 0 ? chunk[0] : chunk[chunk.length - 1];
}

const compatible = (opener: number, closer: number) =>
  opener === closer || opener === 3 || closer === 3;

export function parse(text: string): Run[] {
  const tokens = tokenize(text);
  const boldDelta = tokens.map(() => 0);
  const italicDelta = tokens.map(() => 0);
  const stack: Delim[] = [];
  const delims = new Map<number, Delim>();

  tokens.forEach((token, index) => {
    if (typeof token === 'string') return;
    const before = neighborChar(tokens, index, -1);
    const after = neighborChar(tokens, index, 1);
    const delim: Delim = {
      index,
      count: token <= 3 ? token : 0,
      canOpen: after !== null && !isSpace(after),
      canClose: before !== null && !isSpace(before)
    };
    delims.set(index, delim);
    while (delim.count && delim.canClose) {
      let match = -1;
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (compatible(stack[i].count, delim.count)) {
          match = i;
          break;
        }
      }
      if (match < 0) break;
      const opener = stack[match];
      stack.splice(match + 1);
      const taken = Math.min(opener.count, delim.count);
      const bold = taken >= 2 ? 1 : 0;
      const italic = taken !== 2 ? 1 : 0;
      boldDelta[opener.index] += bold;
      italicDelta[opener.index] += italic;
      boldDelta[index] -= bold;
      italicDelta[index] -= italic;
      opener.count -= taken;
      delim.count -= taken;
      if (!opener.count) stack.pop();
    }
    if (delim.count && delim.canOpen) stack.push(delim);
  });

  const runs: Run[] = [];
  let bold = 0;
  let italic = 0;
  const emit = (chunk: string) => {
    const last = runs[runs.length - 1];
    const style = { bold: bold > 0, italic: italic > 0 };
    if (last && last.bold === style.bold && last.italic === style.italic) {
      last.text += chunk;
    } else {
      runs.push({ text: chunk, ...style });
    }
  };

  tokens.forEach((token, index) => {
    if (typeof token === 'string') {
      emit(token);
      return;
    }
    const delim = delims.get(index)!;
    bold += Math.min(boldDelta[index], 0);
    italic += Math.min(italicDelta[index], 0);
    const leftover = token > 3 ? token : delim.count;
    if (leftover) emit('*'.repeat(leftover));
    bold += Math.max(boldDelta[index], 0);
    italic += Math.max(italicDelta[index], 0);
  });
  return runs;
}

export function toPlain(text: string): string {
  return parse(text)
    .map((run) => run.text)
    .join('');
}

const escapeMarkdown = (text: string) => text.replace(/\\/g, '\\\\').replace(/\*/g, '\\*');

const marker = (bold: boolean, italic: boolean) => '*'.repeat((bold ? 2 : 0) + (italic ? 1 : 0));

const isStyled = (run: Run) => run.bold || run.italic;

function encodeChain(chain: Run[]): string {
  const bold = chain.every((run) => run.bold);
  const italic = chain.every((run) => run.italic);
  if (bold || italic) {
    const inner = chain.map((run) => ({
      text: run.text,
      bold: run.bold && !bold,
      italic: run.italic && !italic
    }));
    const open = marker(bold, italic);
    return open + encodeRuns(inner) + open;
  }
  const split = chain.findIndex((run, index) => index > 0 && !(run.bold && chain[0].bold));
  const head = chain.slice(0, split < 0 ? chain.length : split);
  const shared = head.length > 1 ? head : chain.slice(0, 1);
  return encodeChain(shared) + encodeChain(chain.slice(shared.length));
}

const MAX_SEARCH_CHAIN = 4;

const sameStyle = (a: Run, b: Run) => a.bold === b.bold && a.italic === b.italic;

function encodes(chain: Run[], markdown: string): boolean {
  const runs = parse(markdown);
  return (
    runs.length === chain.length &&
    runs.every((run, index) => run.text === chain[index].text && sameStyle(run, chain[index]))
  );
}

const total = (counts: number[]) => counts.reduce((sum, count) => sum + count, 0);

function searchChain(chain: Run[]): string | null {
  const texts = chain.map((run) => escapeMarkdown(run.text));
  const slots = chain.length + 1;
  const candidates: number[][] = [];
  for (let code = 0; code < 4 ** slots; code += 1) {
    candidates.push(Array.from({ length: slots }, (_, slot) => Math.floor(code / 4 ** slot) % 4));
  }
  candidates.sort((a, b) => total(a) - total(b));
  for (const counts of candidates) {
    const markdown = counts.map((count, slot) => '*'.repeat(count) + (texts[slot] ?? '')).join('');
    if (encodes(chain, markdown)) return markdown;
  }
  return null;
}

function encodeStyled(chain: Run[]): string {
  const direct = encodeChain(chain);
  if (encodes(chain, direct)) return direct;
  const found = chain.length <= MAX_SEARCH_CHAIN ? searchChain(chain) : null;
  if (found !== null) return found;
  const [first, second, ...rest] = chain;
  return encodeStyled(
    mergeRuns([first, { ...second, bold: first.bold, italic: first.italic }, ...rest])
  );
}

function encodeRuns(runs: Run[]): string {
  let out = '';
  let index = 0;
  while (index < runs.length) {
    if (!isStyled(runs[index])) {
      out += escapeMarkdown(runs[index].text);
      index += 1;
      continue;
    }
    let end = index + 1;
    while (end < runs.length && isStyled(runs[end])) end += 1;
    out += encodeStyled(runs.slice(index, end));
    index = end;
  }
  return out;
}

function mergeRuns(runs: Run[]): Run[] {
  const merged: Run[] = [];
  for (const run of runs) {
    if (!run.text) continue;
    const last = merged[merged.length - 1];
    if (last && last.bold === run.bold && last.italic === run.italic) {
      last.text += run.text;
    } else {
      merged.push({ ...run });
    }
  }
  return merged;
}

function splitWhitespace(runs: Run[]): Run[] {
  return runs.flatMap((run) => {
    if (!isStyled(run)) return [run];
    const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(run.text)!;
    return [plainRun(lead), core ? { ...run, text: core } : plainRun(''), plainRun(trail)];
  });
}

export function toMarkdown(runs: Run[]): string {
  return encodeRuns(mergeRuns(splitWhitespace(mergeRuns(runs))));
}
