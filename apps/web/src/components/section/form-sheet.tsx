'use client';

import { useEffect, useRef, useState } from 'react';

import { AlertModal } from '@/components/modal/alert-modal';
import { Button } from '@/components/ui/button';
import { useLeaveWarning } from '@/hooks/use-leave-warning';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { LoadingButton } from '@/components/ui/loading-button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from '@/components/ui/sheet';
import { Tabs } from '@/components/ui/tabs';
import { FormSectionTabs, type FormSectionTab } from './form-sections';
import { SIDE_PANEL_CLASS } from './side-panel';

interface FormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  submitLabel: string;
  isSubmitting: boolean;
  dirty?: boolean;
  hasNewText?: boolean;
  footerStart?: React.ReactNode;
  sections?: readonly FormSectionTab[];
  defaultSection?: string;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void | Promise<void>;
  children: React.ReactNode;
}

const NO_SECTIONS: readonly FormSectionTab[] = [];

const TEXT_INPUT = 'input:not([type=hidden], [type=checkbox], :disabled)';

export function FormSheet({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  isSubmitting,
  dirty = false,
  hasNewText = false,
  footerStart,
  sections = NO_SECTIONS,
  defaultSection,
  onSubmit,
  children
}: FormSheetProps) {
  const protectsNewText = open && dirty && hasNewText;
  useUnsavedChanges(open && dirty);
  useLeaveWarning(protectsNewText);
  const [isLeaving, setIsLeaving] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const hasTabs = sections.length > 0;
  const [section, setSection] = useState(defaultSection ?? sections[0]?.id);

  const [submits, setSubmits] = useState(0);
  const [checkedSubmits, setCheckedSubmits] = useState(0);
  if (submits !== checkedSubmits) {
    setCheckedSubmits(submits);
    const invalid = sections.find((item) => item.invalid);
    if (invalid) setSection(invalid.id);
  }
  const findInSection = (selector: string) =>
    bodyRef.current?.querySelector<HTMLElement>(`[data-form-section]:not([hidden]) ${selector}`);
  useEffect(() => {
    if (submits === 0) return;
    bodyRef.current
      ?.querySelector<HTMLElement>('[data-form-section]:not([hidden]) [aria-invalid=true]')
      ?.focus();
  }, [submits]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    try {
      await onSubmit(event);
    } finally {
      if (hasTabs) setSubmits((count) => count + 1);
    }
  };

  const changeOpen = (next: boolean) => {
    if (!next && protectsNewText) setIsLeaving(true);
    else onOpenChange(next);
  };

  const form = (
    <form
      onSubmit={(event) => void submit(event)}
      noValidate
      className='flex min-h-0 flex-1 flex-col'
    >
      <div ref={bodyRef} className='-mt-1 flex-1 overflow-y-auto px-4 pt-1 pb-4'>
        {children}
      </div>
      {protectsNewText && (
        <p role='status' className='bg-muted/50 border-t px-4 py-2'>
          Your new text is not saved yet. Choose “{submitLabel}” to keep it.
        </p>
      )}
      <SheetFooter className='flex-row items-center justify-between border-t'>
        <div>{footerStart}</div>
        <div className='flex gap-2'>
          <Button
            type='button'
            variant='outline'
            onClick={() => changeOpen(false)}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <LoadingButton type='submit' loading={isSubmitting}>
            {submitLabel}
          </LoadingButton>
        </div>
      </SheetFooter>
    </form>
  );

  return (
    <Sheet open={open} onOpenChange={changeOpen}>
      <SheetContent
        initialFocus={(openType) =>
          (hasTabs && openType !== 'touch' && findInSection(TEXT_INPUT)) || true
        }
        className={SIDE_PANEL_CLASS}
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        {hasTabs ? (
          <Tabs
            value={section}
            onValueChange={(next: string) => {
              setSection(next);
              if (bodyRef.current) bodyRef.current.scrollTop = 0;
            }}
            className='min-h-0 flex-1 gap-0'
          >
            <FormSectionTabs sections={sections} />
            {form}
          </Tabs>
        ) : (
          form
        )}
        <AlertModal
          isOpen={isLeaving}
          loading={false}
          title='Close without saving?'
          description='Your new text and your other changes in this form will be lost.'
          confirmLabel='Close without saving'
          onClose={() => setIsLeaving(false)}
          onConfirm={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}
