'use client';

import { Extension, type KeyboardShortcutCommand } from '@tiptap/core';
import { Bold } from '@tiptap/extension-bold';
import { Document } from '@tiptap/extension-document';
import { HardBreak } from '@tiptap/extension-hard-break';
import { Italic } from '@tiptap/extension-italic';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Text } from '@tiptap/extension-text';
import { Plugin } from '@tiptap/pm/state';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';

import { Icons } from '@/components/icons';
import { Toggle } from '@/components/ui/toggle';
import { cn } from '@/lib/utils';
import { docToText, matchesText, textToDoc } from './doc';

export interface RichTextEditorHandle {
  focus: () => void;
}

export interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  multiline?: boolean;
  id?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  invalid?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  maxLength?: number;
  onEnter?: () => void;
  onBackspaceEmpty?: () => boolean;
  onPasteLines?: (pasted: string, before: string, after: string) => void;
  ref?: Ref<RichTextEditorHandle>;
}

type Handlers = Pick<
  RichTextEditorProps,
  'onChange' | 'onBlur' | 'onEnter' | 'onBackspaceEmpty' | 'onPasteLines' | 'maxLength'
>;

function attributesFor(props: RichTextEditorProps): Record<string, string> {
  const attributes: Record<string, string> = {
    role: 'textbox',
    'aria-multiline': String(Boolean(props.multiline)),
    class: cn(
      'outline-none',
      props.multiline ? 'min-h-16 px-2.5 py-2' : 'px-2.5 py-1',
      props.className
    )
  };
  if (props.id) attributes.id = props.id;
  if (props['aria-label']) attributes['aria-label'] = props['aria-label'];
  if (props['aria-labelledby']) attributes['aria-labelledby'] = props['aria-labelledby'];
  if (props.invalid) attributes['aria-invalid'] = 'true';
  if (props.disabled) attributes['aria-disabled'] = 'true';
  return attributes;
}

class HandlerBox {
  constructor(private value: Handlers) {}

  get current() {
    return this.value;
  }

  update(value: Handlers) {
    this.value = value;
  }
}

function buildExtensions(multiline: boolean, handlers: HandlerBox) {
  const keys = Extension.create({
    name: 'richTextKeys',
    addKeyboardShortcuts(): Record<string, KeyboardShortcutCommand> {
      if (multiline) return {};
      return {
        Enter: () => {
          handlers.current.onEnter?.();
          return true;
        },
        'Shift-Enter': () => true,
        Backspace: ({ editor }) =>
          editor.isEmpty ? (handlers.current.onBackspaceEmpty?.() ?? false) : false
      };
    }
  });
  const maxLength = Extension.create({
    name: 'richTextMaxLength',
    addProseMirrorPlugins() {
      return [
        new Plugin({
          filterTransaction: (tr, state) => {
            const max = handlers.current.maxLength;
            if (!max || !tr.docChanged || tr.getMeta('preventUpdate')) return true;
            const length = tr.doc.textContent.length;
            return length <= max || length <= state.doc.textContent.length;
          }
        })
      ];
    }
  });
  return [
    multiline ? Document : Document.extend({ content: 'paragraph' }),
    Paragraph,
    Text,
    Bold,
    Italic,
    ...(multiline ? [HardBreak] : []),
    maxLength,
    keys
  ];
}

export function RichTextEditor(props: RichTextEditorProps) {
  const { value, multiline = false, disabled = false, placeholder, autoFocus = false, ref } = props;
  const [handlers] = useState(() => new HandlerBox(props));
  const [extensions] = useState(() => buildExtensions(multiline, handlers));
  const emitted = useRef(value);
  const pendingFocus = useRef(false);
  const instance = useRef<Editor | null>(null);

  useEffect(() => {
    handlers.update(props);
  });

  const editor = useEditor(
    {
      immediatelyRender: false,
      enableInputRules: false,
      enablePasteRules: false,
      autofocus: autoFocus ? 'end' : false,
      editable: !disabled,
      content: textToDoc(value, multiline),
      extensions,
      editorProps: {
        attributes: attributesFor(props),
        handlePaste: (view, event) => {
          const pasted = event.clipboardData?.getData('text/plain') ?? '';
          if (multiline || !/[\r\n]/.test(pasted)) return false;
          event.preventDefault();
          const { doc, selection } = view.state;
          const before = docToText(doc.cut(0, selection.from).toJSON());
          const after = docToText(doc.cut(selection.to).toJSON());
          handlers.current.onPasteLines?.(pasted, before, after);
          return true;
        }
      },
      onCreate: ({ editor: created }) => {
        instance.current = created;
        if (!pendingFocus.current) return;
        pendingFocus.current = false;
        created.commands.focus('end');
      },
      onDestroy: () => {
        instance.current = null;
      },
      onUpdate: ({ editor: current }) => {
        const text = docToText(current.getJSON());
        emitted.current = text;
        handlers.current.onChange(text);
      },
      onBlur: ({ editor: current }) => {
        const content = current.getJSON();
        const text = docToText(content);
        if (!matchesText(content, text)) {
          current.commands.setContent(textToDoc(text, multiline), { emitUpdate: false });
        }
        handlers.current.onBlur?.();
      }
    },
    []
  );

  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        if (instance.current) instance.current.commands.focus('end');
        else pendingFocus.current = true;
      }
    }),
    []
  );

  useEffect(() => {
    if (!editor || value === emitted.current) return;
    emitted.current = value;
    if (docToText(editor.getJSON()) === value) return;
    editor.commands.setContent(textToDoc(value, multiline), { emitUpdate: false });
  }, [editor, value, multiline]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled, false);
    editor.setOptions({
      editorProps: { ...editor.options.editorProps, attributes: attributesFor(props) }
    });
  });

  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      bold: current?.isActive('bold') ?? false,
      italic: current?.isActive('italic') ?? false,
      empty: current?.isEmpty ?? !value
    })
  });

  const toggle = (mark: 'bold' | 'italic') => {
    if (!editor) return;
    const chain = editor.chain().focus();
    (mark === 'bold' ? chain.toggleBold() : chain.toggleItalic()).run();
  };

  const tools = (
    <div className='flex shrink-0 items-center gap-0.5' role='toolbar' aria-label='Formatting'>
      {(['bold', 'italic'] as const).map((mark) => {
        const MarkIcon = mark === 'bold' ? Icons.bold : Icons.italic;
        return (
          <Toggle
            key={mark}
            size='sm'
            className='h-6 min-w-6 px-1'
            aria-label={mark === 'bold' ? 'Bold' : 'Italic'}
            pressed={state?.[mark] ?? false}
            disabled={disabled || !editor}
            onMouseDown={(event) => event.preventDefault()}
            onPressedChange={() => toggle(mark)}
          >
            <MarkIcon />
          </Toggle>
        );
      })}
    </div>
  );

  return (
    <div
      data-slot='rich-text-editor'
      data-invalid={props.invalid || undefined}
      className={cn(
        'border-input focus-within:border-ring focus-within:ring-ring/50 data-invalid:border-destructive data-invalid:ring-destructive/20 dark:data-invalid:border-destructive/50 dark:data-invalid:ring-destructive/40 dark:bg-input/30 w-full min-w-0 rounded-lg border bg-transparent text-base transition-colors focus-within:ring-3 data-invalid:ring-3 md:text-sm',
        'flex flex-col',
        disabled && 'bg-input/50 dark:bg-input/80 cursor-not-allowed opacity-50'
      )}
    >
      <div className='border-input flex border-b px-1 py-1'>{tools}</div>
      <div className='relative min-w-0 flex-1'>
        {placeholder && (state?.empty ?? !value) && (
          <span
            aria-hidden
            className={cn(
              'text-muted-foreground pointer-events-none absolute top-0 left-0',
              multiline ? 'px-2.5 py-2' : 'px-2.5 py-1'
            )}
          >
            {placeholder}
          </span>
        )}
        <EditorContent
          editor={editor}
          className='[&_.ProseMirror]:break-words [&_.ProseMirror]:whitespace-pre-wrap'
        />
      </div>
    </div>
  );
}
