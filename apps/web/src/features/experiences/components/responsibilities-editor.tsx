'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { Icons } from '@/components/icons';
import {
  RichTextEditor,
  type RichTextEditorHandle
} from '@/components/rich-text-editor/rich-text-editor';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import {
  MAX_RESPONSIBILITIES,
  MAX_RESPONSIBILITY_LENGTH,
  pasteIntoRows,
  responsibilityLength
} from '../lib/responsibilities';

let keyCounter = 0;
const makeKey = () => `row-${keyCounter++}`;

interface Row {
  key: string;
  text: string;
}

const rowsFrom = (value: readonly string[]): Row[] =>
  (value.length > 0 ? value : ['']).map((text) => ({ key: makeKey(), text }));

const showsValue = (rows: readonly Row[], value: readonly string[]) =>
  value.length === 0
    ? rows.every((row) => row.text === '')
    : value.length === rows.length && value.every((text, index) => text === rows[index].text);

interface FocusTarget {
  key: string;
  target: 'input';
}

interface ResponsibilitiesEditorProps {
  value: readonly string[];
  onChange: (value: string[]) => void;
  onBlur?: () => void;
  action?: React.ReactNode;
  error?: { message?: string } | Array<{ message?: string } | undefined>;
}

export function ResponsibilitiesEditor({
  value,
  onChange,
  onBlur,
  action,
  error
}: ResponsibilitiesEditorProps) {
  const labelId = useId();
  const editors = useRef(new Map<string, RichTextEditorHandle>());
  const [focusRequest, setFocusRequest] = useState<FocusTarget | null>(null);

  const [rows, setRows] = useState<Row[]>(() => rowsFrom(value));
  const [seenValue, setSeenValue] = useState(value);
  if (value !== seenValue) {
    setSeenValue(value);
    if (!showsValue(rows, value)) {
      setRows(rowsFrom(value));
      setFocusRequest(null);
    }
  }

  useEffect(() => {
    const focus = focusRequest;
    if (!focus) return;
    editors.current.get(focus.key)?.focus();
  }, [focusRequest]);

  const commit = (next: Row[], focus: FocusTarget | null = null) => {
    setFocusRequest(focus && { ...focus });
    setRows(next);
    onChange(next.map((row) => row.text));
  };

  const atLimit = rows.length >= MAX_RESPONSIBILITIES;
  const listError = error && !Array.isArray(error) ? error.message : undefined;
  const rowError = (index: number) => (Array.isArray(error) ? error[index]?.message : undefined);

  const addRowAfter = (index: number) => {
    if (atLimit) return;
    const created: Row = { key: makeKey(), text: '' };
    commit([...rows.slice(0, index + 1), created, ...rows.slice(index + 1)], {
      key: created.key,
      target: 'input'
    });
  };

  const removeRow = (index: number, focusKey: string | undefined) => {
    const next = rows.filter((_, position) => position !== index);
    commit(
      next.length > 0 ? next : [{ key: makeKey(), text: '' }],
      focusKey ? { key: focusKey, target: 'input' } : null
    );
  };

  const onBackspaceEmpty = (index: number) => {
    if (index === 0) return false;
    removeRow(index, rows[index - 1].key);
    return true;
  };

  const onPasteLines = (index: number, pasted: string, before: string, after: string) => {
    const result = pasteIntoRows(
      rows.map((row) => row.text),
      index,
      before,
      after,
      pasted
    );
    const inserted = result.rows.length - rows.length + 1;
    const next = result.rows.map((text, position) => {
      if (position <= index) return { key: rows[position].key, text };
      if (position < index + inserted) return { key: makeKey(), text };
      return { key: rows[position - inserted + 1].key, text };
    });
    commit(next, { key: next[result.focusIndex].key, target: 'input' });
  };

  return (
    <Field
      role='group'
      aria-labelledby={labelId}
      data-field='functions'
      data-invalid={Boolean(listError)}
    >
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <FieldLabel id={labelId}>Responsibilities</FieldLabel>
        {action}
      </div>
      <div className='flex flex-col gap-2'>
        {rows.map((row, index) => {
          const message =
            rowError(index) ??
            (responsibilityLength(row.text) >= MAX_RESPONSIBILITY_LENGTH
              ? `Maximum ${MAX_RESPONSIBILITY_LENGTH} characters`
              : undefined);
          return (
            <div key={row.key} data-row-key={row.key} className='flex flex-col gap-1'>
              <div className='flex items-start gap-1.5'>
                <RichTextEditor
                  ref={(handle) => {
                    if (handle) editors.current.set(row.key, handle);
                    else editors.current.delete(row.key);
                  }}
                  maxLength={MAX_RESPONSIBILITY_LENGTH}
                  className='min-h-12'
                  aria-label={`Responsibility ${index + 1}`}
                  invalid={Boolean(message)}
                  placeholder={index === 0 ? 'Designed the payments API' : undefined}
                  value={row.text}
                  onChange={(text) =>
                    commit(
                      rows.map((item, position) => (position === index ? { ...item, text } : item))
                    )
                  }
                  onEnter={() => addRowAfter(index)}
                  onBackspaceEmpty={() => onBackspaceEmpty(index)}
                  onPasteLines={(pasted, before, after) =>
                    onPasteLines(index, pasted, before, after)
                  }
                  onBlur={onBlur}
                />
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  aria-label={`Remove responsibility ${index + 1}`}
                  onClick={() => removeRow(index, (rows[index + 1] ?? rows[index - 1])?.key)}
                >
                  <Icons.close />
                </Button>
              </div>
              <FieldError errors={[message ? { message } : undefined]} />
            </div>
          );
        })}
      </div>
      <div className='flex items-center gap-3'>
        <Button
          type='button'
          variant='outline'
          size='sm'
          disabled={atLimit}
          onClick={() => addRowAfter(rows.length - 1)}
        >
          <Icons.add />
          Add responsibility
        </Button>
        {atLimit && (
          <FieldDescription>Maximum {MAX_RESPONSIBILITIES} responsibilities</FieldDescription>
        )}
      </div>
      <FieldError errors={[listError ? { message: listError } : undefined]} />
    </Field>
  );
}
