'use client';

import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { FileDropzone } from '@/components/file-dropzone';
import { Icons } from '@/components/icons';
import { SectionLoadError } from '@/components/section/section-table';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { LoadingButton } from '@/components/ui/loading-button';
import { Skeleton } from '@/components/ui/skeleton';
import { settingsNavItem } from '@/config/nav-config';
import { AI_PROVIDERS } from '@/features/ai-settings/schemas/ai-settings';
import { useInvalidateCurrentCv } from '@/features/cvs/hooks/use-current-cv';
import { errorMessage } from '@/lib/api/errors';
import { ApiError } from '@/lib/api/fetcher';
import {
  cancelCvImport,
  startCvImport,
  useConfirmCvImport
} from '@/lib/api/generated/endpoints/cv-import/cv-import';
import { getListMyCvsQueryKey, getReadMyCvQueryKey } from '@/lib/api/generated/endpoints/cvs/cvs';
import { useReadMyAiSettings } from '@/lib/api/generated/endpoints/users/users';
import type { CVImportRead } from '@/lib/api/generated/models';
import { CV_HEADER } from '@/lib/cvs/constants';
import { confirmation, suggestedSelection, type DraftAnswers } from '../lib/cv-draft';
import { CV_FILE_ACCEPT, CV_FILE_HINT, cvFileError } from '../lib/cv-file';
import { DraftQuestions } from './draft-questions';
import { DraftReview } from './draft-review';

const EXPIRED_MESSAGE = 'This import expired. Choose your file again.';

function discardImport(importId: string, cvId: string) {
  cancelCvImport(importId, { headers: { [CV_HEADER]: cvId } }).catch((error: unknown) =>
    console.error('[cv-import] could not cancel the import', error)
  );
}

type Step = 'file' | 'questions' | 'review';

const STEP_TEXT: Record<Step, { title: string; description: string }> = {
  file: {
    title: 'Import your current CV',
    description: 'AI reads your file and fills in what it finds. Nothing changes until you confirm.'
  },
  questions: {
    title: 'Clarify some details',
    description:
      'Your file does not make these clear. You can leave any blank, but that item is not added.'
  },
  review: {
    title: 'Review what was found',
    description: 'Choose what goes into your CV. You can edit it afterwards.'
  }
};

function FileStep({
  fileName,
  error,
  isReading,
  onFile
}: {
  fileName?: string;
  error?: string;
  isReading: boolean;
  onFile: (file: File) => void;
}) {
  const settings = useReadMyAiSettings();

  if (settings.isPending) {
    return <Skeleton className='h-52 w-full' role='status' aria-label='Loading' />;
  }
  if (!settings.data) {
    return <SectionLoadError error={settings.error} onRetry={() => void settings.refetch()} />;
  }
  const { provider } = settings.data;
  if (!provider) {
    return (
      <div className='flex flex-col items-start gap-3'>
        <p>Aptum uses AI to read your file. First, add your AI key in Settings.</p>
        <Link href={settingsNavItem.url} className={buttonVariants()}>
          Go to Settings
        </Link>
      </div>
    );
  }
  const name = AI_PROVIDERS.find((option) => option.value === provider)?.label ?? provider;
  return (
    <>
      <p>
        The text of your CV, contact details included, is sent to {name}, your AI provider, which
        charges you for it.
      </p>
      <FileDropzone
        label='CV file'
        accept={CV_FILE_ACCEPT}
        hint={CV_FILE_HINT}
        prompt='Drag your CV here'
        readingText='Reading your CV… This can take a minute or two.'
        fileName={fileName}
        error={error}
        isReading={isReading}
        onFile={onFile}
      />
    </>
  );
}

interface ImportCvDialogProps {
  cvId: string;
  onClose: () => void;
}

export function ImportCvDialog({ cvId, onClose }: ImportCvDialogProps) {
  const [step, setStep] = useState<Step>('file');
  const [fileName, setFileName] = useState<string>();
  const [fileError, setFileError] = useState<string>();
  const [isReading, setIsReading] = useState(false);
  const [draft, setDraft] = useState<CVImportRead | null>(null);
  const [answers, setAnswers] = useState<DraftAnswers>({});
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [targetId, setTargetId] = useState<string>();
  const [saveError, setSaveError] = useState<string>();
  const queryClient = useQueryClient();
  const invalidateCurrentCv = useInvalidateCurrentCv();
  const confirm = useConfirmCvImport();
  const request = useRef<AbortController>(null);
  const openImportId = useRef<string>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      request.current?.abort();
      if (openImportId.current) discardImport(openImportId.current, cvId);
    },
    [cvId]
  );

  const goTo = (next: Step, questionId?: string) => {
    setStep(next);
    setTargetId(questionId);
    setSaveError(undefined);
    body.current?.scrollTo?.({ top: 0 });
    body.current?.focus();
  };

  const openFile = async (file: File) => {
    const invalid = cvFileError(file);
    setFileName(file.name);
    setFileError(invalid);
    if (invalid) return;
    const controller = new AbortController();
    request.current = controller;
    setIsReading(true);
    body.current?.focus();
    try {
      const result = await startCvImport({ file }, { signal: controller.signal });
      if (controller.signal.aborted) {
        discardImport(result.id, cvId);
        return;
      }
      openImportId.current = result.id;
      setDraft(result);
      setAnswers({});
      setSelected(suggestedSelection(result));
      goTo(result.questions.length > 0 ? 'questions' : 'review');
    } catch (error) {
      if (controller.signal.aborted) return;
      setFileError(errorMessage(error, 'Could not read your CV. Try again.'));
    }
    setIsReading(false);
  };

  const reset = (error?: string) => {
    setDraft(null);
    setFileName(undefined);
    setFileError(error);
    goTo('file');
  };

  const chooseAnother = () => {
    if (openImportId.current) discardImport(openImportId.current, cvId);
    openImportId.current = null;
    reset();
  };

  const select = (itemId: string, isSelected: boolean) =>
    setSelected((all) => {
      const next = new Set(all);
      if (isSelected) next.add(itemId);
      else next.delete(itemId);
      return next;
    });

  const chosen = draft ? confirmation(draft, answers, selected) : null;

  const save = async () => {
    if (!draft || !chosen) return;
    setSaveError(undefined);
    openImportId.current = null;
    try {
      const updated = await confirm.mutateAsync({ importId: draft.id, data: chosen });
      queryClient.setQueryData(getReadMyCvQueryKey(), updated);
      void invalidateCurrentCv();
      void queryClient.invalidateQueries({ queryKey: getListMyCvsQueryKey() });
      toast.success('Your CV was updated');
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        reset(EXPIRED_MESSAGE);
        return;
      }
      openImportId.current = draft.id;
      setSaveError(errorMessage(error, 'Could not save your CV. Try again.'));
    }
  };

  const { title, description } = STEP_TEXT[step];

  return (
    <Dialog
      open
      disablePointerDismissal
      onOpenChange={(open) => !open && !confirm.isPending && onClose()}
    >
      <DialogContent className='max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div
          ref={body}
          role='group'
          aria-label={title}
          tabIndex={-1}
          className='-mx-4 flex flex-col gap-4 overflow-y-auto px-4 py-1 outline-none'
        >
          {step === 'file' && (
            <FileStep
              fileName={fileName}
              error={fileError}
              isReading={isReading}
              onFile={(file) => void openFile(file)}
            />
          )}
          {step !== 'file' && (
            <div className='flex items-center gap-3 rounded-lg border p-3'>
              <Icons.cv aria-hidden className='text-muted-foreground size-5 shrink-0' />
              <p className='min-w-0 flex-1 truncate' title={fileName}>
                {fileName}
              </p>
              <Button
                size='sm'
                variant='ghost'
                disabled={confirm.isPending}
                onClick={chooseAnother}
              >
                Change file
              </Button>
            </div>
          )}
          {draft && step === 'questions' && (
            <DraftQuestions
              questions={draft.questions}
              answers={answers}
              targetId={targetId}
              onAnswer={(questionId, value) =>
                setAnswers((all) => ({ ...all, [questionId]: value }))
              }
            />
          )}
          {draft && step === 'review' && (
            <DraftReview
              draft={draft}
              answers={answers}
              selected={selected}
              onSelect={select}
              onAnswerMissing={(questionId) => goTo('questions', questionId)}
            />
          )}
        </div>
        <DialogFooter>
          {saveError && (
            <Alert variant='destructive' className='sm:mr-auto'>
              <AlertDescription>{saveError}</AlertDescription>
            </Alert>
          )}
          {step === 'review' && draft && draft.questions.length > 0 ? (
            <Button
              variant='outline'
              disabled={confirm.isPending}
              onClick={() => goTo('questions')}
            >
              Back
            </Button>
          ) : (
            <Button variant='outline' disabled={confirm.isPending} onClick={onClose}>
              Cancel
            </Button>
          )}
          {step === 'questions' && <Button onClick={() => goTo('review')}>Continue</Button>}
          {step === 'review' && (
            <LoadingButton
              disabled={!chosen?.item_ids.length}
              loading={confirm.isPending}
              loadingLabel='Saving your CV…'
              onClick={() => void save()}
            >
              Add to my CV
            </LoadingButton>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
