'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { FileDropzone } from '@/components/file-dropzone';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { errorMessage } from '@/lib/api/errors';
import type { ProfileRead } from '@/lib/api/generated/models';
import { suggestedSelection, type CvDraft, type DraftAnswers } from '../lib/cv-draft';
import { CV_FILE_ACCEPT, CV_FILE_HINT, cvFileError } from '../lib/cv-file';
import { interpretCvMock } from '../lib/interpret-cv-mock';
import { DraftQuestions } from './draft-questions';
import { DraftReview } from './draft-review';

type Step = 'file' | 'questions' | 'review';

const STEP_TEXT: Record<Step, { title: string; description: string }> = {
  file: {
    title: 'Import your current CV',
    description: 'AI reads your file and fills in what it finds. Nothing changes until you confirm.'
  },
  questions: {
    title: 'Clarify some details',
    description: 'Your file does not make these clear. Leave blank anything you prefer to skip.'
  },
  review: {
    title: 'Review what was found',
    description: 'Choose what goes into your CV. You can edit it afterwards.'
  }
};

interface ImportCvDialogProps {
  profile: ProfileRead;
  onClose: () => void;
}

export function ImportCvDialog({ profile, onClose }: ImportCvDialogProps) {
  const [step, setStep] = useState<Step>('file');
  const [fileName, setFileName] = useState<string>();
  const [fileError, setFileError] = useState<string>();
  const [isReading, setIsReading] = useState(false);
  const [draft, setDraft] = useState<CvDraft | null>(null);
  const [answers, setAnswers] = useState<DraftAnswers>({});
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const request = useRef<AbortController>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => () => request.current?.abort(), []);

  const goTo = (next: Step) => {
    setStep(next);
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
    try {
      const result = await interpretCvMock(file, profile, controller.signal);
      setDraft(result);
      setAnswers({});
      setSelected(suggestedSelection(result));
      goTo(result.questions.length > 0 ? 'questions' : 'review');
    } catch (error) {
      if (controller.signal.aborted) return;
      setFileError(errorMessage(error, 'Could not read your CV'));
    }
    setIsReading(false);
  };

  const chooseAnother = () => {
    setDraft(null);
    setFileName(undefined);
    goTo('file');
  };

  const select = (itemId: string, isSelected: boolean) =>
    setSelected((all) => {
      const next = new Set(all);
      if (isSelected) next.add(itemId);
      else next.delete(itemId);
      return next;
    });

  const finish = () => {
    toast.info('This is a preview. Your CV was not changed.');
    onClose();
  };

  const { title, description } = STEP_TEXT[step];

  return (
    <Dialog open disablePointerDismissal onOpenChange={(open) => !open && onClose()}>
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
          <p className='bg-muted/50 flex items-start gap-2 rounded-lg p-3'>
            <Icons.info aria-hidden className='mt-0.5 size-4 shrink-0' />
            <span>
              Preview with sample data. Your file stays in this browser and is not read yet.
            </span>
          </p>
          {step === 'file' && (
            <FileDropzone
              label='CV file'
              accept={CV_FILE_ACCEPT}
              hint={CV_FILE_HINT}
              prompt='Drag your CV here'
              readingText='Reading your CV…'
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
              <Button size='sm' variant='ghost' onClick={chooseAnother}>
                Change file
              </Button>
            </div>
          )}
          {draft && step === 'questions' && (
            <DraftQuestions
              questions={draft.questions}
              answers={answers}
              onAnswer={(questionId, value) =>
                setAnswers((all) => ({ ...all, [questionId]: value }))
              }
            />
          )}
          {draft && step === 'review' && (
            <DraftReview draft={draft} answers={answers} selected={selected} onSelect={select} />
          )}
        </div>
        <DialogFooter>
          {step === 'review' && draft && draft.questions.length > 0 ? (
            <Button variant='outline' onClick={() => goTo('questions')}>
              Back
            </Button>
          ) : (
            <Button variant='outline' onClick={onClose}>
              Cancel
            </Button>
          )}
          {step === 'questions' && <Button onClick={() => goTo('review')}>Continue</Button>}
          {step === 'review' && (
            <Button disabled={selected.size === 0} onClick={finish}>
              Add to my CV
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
