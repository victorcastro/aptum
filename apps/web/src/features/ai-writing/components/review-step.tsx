'use client';

import { useId } from 'react';

import { Icons } from '@/components/icons';
import { RichTextEditor } from '@/components/rich-text-editor/rich-text-editor';
import { Button } from '@/components/ui/button';
import type { TextKind } from '@/lib/api/generated/models';
import { plainRun, toMarkdown } from '@/lib/richtext';
import { cn } from '@/lib/utils';
import { joinedText, MAX_ITEM_LENGTH } from '../lib/text-improvement';
import { CurrentText } from './describe-step';

export interface Passage {
  key: string;
  text: string;
}

const pastedInOneLine = (pasted: string) =>
  toMarkdown([plainRun(pasted.replace(/\s+/g, ' ').trim().slice(0, MAX_ITEM_LENGTH))]);

interface ReviewStepProps {
  kind: TextKind;
  current: readonly string[];
  passages: Passage[];
  notices: readonly string[];
  onPassages: (passages: Passage[]) => void;
}

export function ReviewStep({ kind, current, passages, notices, onPassages }: ReviewStepProps) {
  const id = useId();
  const hasCurrent = joinedText(current) !== '';
  const isList = kind === 'responsibilities';

  const change = (key: string, text: string) =>
    onPassages(passages.map((passage) => (passage.key === key ? { key, text } : passage)));

  return (
    <>
      {notices.length > 0 && (
        <section aria-labelledby={`${id}-notices`} className='bg-muted/50 rounded-lg p-3'>
          <h3 id={`${id}-notices`} className='mb-1 font-medium'>
            Check before you use it
          </h3>
          <ul className='list-disc pl-5 wrap-anywhere'>
            {notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
        </section>
      )}
      <div className={cn('grid gap-4', hasCurrent && 'sm:grid-cols-2')}>
        {hasCurrent && (
          <section aria-labelledby={`${id}-current`} className='min-w-0'>
            <h3 id={`${id}-current`} className='mb-2 font-medium'>
              Your current text
            </h3>
            <div className='text-muted-foreground'>
              <CurrentText kind={kind} current={current} />
            </div>
          </section>
        )}
        <section aria-labelledby={`${id}-new`} className='min-w-0'>
          <h3 id={`${id}-new`} className='mb-2 font-medium'>
            New text
          </h3>
          <div className='flex flex-col gap-2'>
            {passages.map(({ key, text }, index) =>
              isList ? (
                <div key={key} className='flex items-start gap-1.5'>
                  <RichTextEditor
                    aria-label={`New responsibility ${index + 1}`}
                    className='min-h-12'
                    maxLength={MAX_ITEM_LENGTH}
                    value={text}
                    onChange={(next) => change(key, next)}
                    onPasteLines={(pasted, before, after) =>
                      change(key, before + pastedInOneLine(pasted) + after)
                    }
                  />
                  <Button
                    type='button'
                    variant='ghost'
                    size='icon-sm'
                    aria-label={`Remove new responsibility ${index + 1}`}
                    onClick={() => onPassages(passages.filter((passage) => passage.key !== key))}
                  >
                    <Icons.close />
                  </Button>
                </div>
              ) : (
                <RichTextEditor
                  key={key}
                  multiline
                  aria-labelledby={`${id}-new`}
                  className='min-h-40'
                  value={text}
                  onChange={(next) => change(key, next)}
                />
              )
            )}
            {passages.length === 0 && <p>You removed everything. There is nothing to use.</p>}
          </div>
        </section>
      </div>
    </>
  );
}
