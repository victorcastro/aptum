import { Fragment, type ReactNode } from 'react';

import { parse } from '@/lib/richtext';

function withBreaks(text: string, key: string): ReactNode[] {
  return text
    .split(/\r?\n/)
    .flatMap((line, index) => (index === 0 ? [line] : [<br key={`${key}-br-${index}`} />, line]))
    .filter((node) => node !== '');
}

export function RichText({ text }: { text: string }) {
  return (
    <>
      {parse(text).map((run, index) => {
        const key = String(index);
        let node: ReactNode = withBreaks(run.text, key);
        if (run.italic) node = <em>{node}</em>;
        if (run.bold) node = <strong>{node}</strong>;
        return <Fragment key={key}>{node}</Fragment>;
      })}
    </>
  );
}
