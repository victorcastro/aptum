'use client';

import { useEffect, useRef, useState } from 'react';

import { ExternalLink } from '@/components/external-link';
import { AlertModal } from '@/components/modal/alert-modal';
import { SectionLoadError } from '@/components/section/section-table';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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
import { Spinner } from '@/components/ui/spinner';
import { settingsNavItem } from '@/config/nav-config';
import { AI_PROVIDERS } from '@/features/ai-settings/schemas/ai-settings';
import { useLeaveWarning } from '@/hooks/use-leave-warning';
import { errorMessage } from '@/lib/api/errors';
import { ApiError } from '@/lib/api/fetcher';
import {
  answerTextImprovement,
  discardTextImprovement,
  startTextImprovement
} from '@/lib/api/generated/endpoints/text-improvement/text-improvement';
import { useReadMyAiSettings } from '@/lib/api/generated/endpoints/users/users';
import type {
  TextImprovementQuestion,
  TextImprovementRead,
  TextKind
} from '@/lib/api/generated/models';
import { CV_HEADER } from '@/lib/cvs/constants';
import { getBoundCv } from '@/lib/cvs/cv-binding';
import { cn } from '@/lib/utils';
import {
  answersRequest,
  descriptionError,
  descriptionWithAnswers,
  improvementRequest,
  joinedText,
  suggestedLanguage,
  type QuestionAnswers,
  type WritingSource
} from '../lib/text-improvement';
import { DescribeStep } from './describe-step';
import { QuestionsStep } from './questions-step';
import { ReviewStep, type Passage } from './review-step';

const EXPIRED_MESSAGE =
  'These questions expired. Everything you wrote is still here. Choose Continue to start again, which is charged again.';

interface PendingDraft {
  id: string;
  cvId: string | null;
}

function discardDraft({ id, cvId }: PendingDraft) {
  const headers = cvId ? { [CV_HEADER]: cvId } : undefined;
  discardTextImprovement(id, { headers }).catch((error: unknown) => {
    if (error instanceof ApiError && [404, 409].includes(error.status)) return;
    console.error('[ai-writing] could not discard the text', error);
  });
}

type Stage =
  | { step: 'describe' }
  | { step: 'questions'; id: string; questions: TextImprovementQuestion[] }
  | { step: 'review'; notices: string[] };

type Step = Stage['step'];

const STEP_TEXT: Record<Step, { title: string; description: string }> = {
  describe: {
    title: 'Improve with AI',
    description: 'Say it in your own words. AI writes a text for your CV, and you check it first.'
  },
  questions: {
    title: 'A few more details',
    description: 'These make your text stronger. All of them are optional.'
  },
  review: {
    title: 'Review the new text',
    description: 'AI can make mistakes. Read it and change anything you want.'
  }
};

const DISCARD_TEXT: Record<
  Step | 'working',
  Record<'title' | 'description' | 'confirmLabel', string>
> = {
  working: {
    title: 'Stop writing your text?',
    description: 'Your AI provider may still charge you. Starting again is charged again.',
    confirmLabel: 'Stop writing'
  },
  describe: {
    title: 'Discard what you wrote?',
    description: 'You will have to write it again.',
    confirmLabel: 'Discard'
  },
  questions: {
    title: 'Discard these questions?',
    description: 'Your answers will be lost. Starting again is charged again.',
    confirmLabel: 'Discard'
  },
  review: {
    title: 'Discard the new text?',
    description: 'You will lose it. Writing it again is charged again.',
    confirmLabel: 'Discard'
  }
};

interface ImproveTextDialogProps {
  kind: TextKind;
  source: WritingSource;
  onUse: (passages: string[]) => void;
  onClose: () => void;
}

export function ImproveTextDialog({ kind, source, onUse, onClose }: ImproveTextDialogProps) {
  const [stage, setStage] = useState<Stage>({ step: 'describe' });
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState(suggestedLanguage);
  const [answers, setAnswers] = useState<QuestionAnswers>({});
  const [passages, setPassages] = useState<Passage[]>([]);
  const [isWorking, setIsWorking] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [interrupted, setInterrupted] = useState<Step | 'working'>('describe');
  const [showsMissing, setShowsMissing] = useState(false);
  const [error, setError] = useState<string>();
  const settings = useReadMyAiSettings({
    query: { refetchOnMount: 'always', refetchOnWindowFocus: 'always' }
  });
  const request = useRef<AbortController>(null);
  const pendingDraft = useRef<PendingDraft>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      request.current?.abort();
      if (pendingDraft.current) discardDraft(pendingDraft.current);
    },
    []
  );

  const { step } = stage;
  const hasWorkToLose = isWorking || step !== 'describe' || description.trim() !== '';
  useLeaveWarning(hasWorkToLose);

  const goTo = (next: Stage) => {
    setStage(next);
    body.current?.scrollTo?.({ top: 0 });
    body.current?.focus();
  };

  const show = (result: TextImprovementRead, cvId: string | null) => {
    setIsLeaving(false);
    if (result.status === 'questions' && result.id) {
      pendingDraft.current = { id: result.id, cvId };
      setAnswers({});
      goTo({ step: 'questions', id: result.id, questions: result.questions });
      return;
    }
    pendingDraft.current = null;
    const texts = result.items ?? [result.text ?? ''];
    setPassages(texts.map((text, index) => ({ key: String(index), text })));
    goTo({ step: 'review', notices: result.notices });
  };

  const startAgain = (questions: TextImprovementQuestion[]) => {
    pendingDraft.current = null;
    setDescription(descriptionWithAnswers(description, questions, answers));
    setError(EXPIRED_MESSAGE);
    goTo({ step: 'describe' });
  };

  const run = async (send: (options: RequestInit) => Promise<TextImprovementRead>) => {
    const controller = new AbortController();
    const cvId = getBoundCv();
    request.current = controller;
    setError(undefined);
    setIsWorking(true);
    body.current?.focus();
    try {
      const result = await send({ signal: controller.signal });
      if (controller.signal.aborted) {
        if (result.id) discardDraft({ id: result.id, cvId });
        return;
      }
      show(result, cvId);
    } catch (failure) {
      if (controller.signal.aborted) return;
      setIsLeaving(false);
      const status = failure instanceof ApiError ? failure.status : null;
      if (status === 404 && stage.step === 'questions') {
        startAgain(stage.questions);
      } else {
        setError(errorMessage(failure, 'Could not write your text. Try again.'));
      }
      if (status === 400) void settings.refetch();
    }
    setIsWorking(false);
  };

  const describe = () => {
    setShowsMissing(true);
    if (descriptionError(description, source.current)) return;
    void run((options) =>
      startTextImprovement(improvementRequest(kind, language, description, source), options)
    );
  };

  const answer = (id: string, questions: TextImprovementQuestion[]) =>
    void run((options) => answerTextImprovement(id, answersRequest(questions, answers), options));

  const askToLeave = () => {
    if (!hasWorkToLose) {
      onClose();
      return;
    }
    setInterrupted(isWorking ? 'working' : step);
    setIsLeaving(true);
  };

  const chosen = passages.map(({ text }) => text.trim()).filter(Boolean);
  const provider = settings.data?.provider;
  const providerName =
    AI_PROVIDERS.find((option) => option.value === provider)?.label ?? provider ?? '';
  const problem = descriptionError(description, source.current);
  const { title, description: help } = STEP_TEXT[step];

  return (
    <Dialog open disablePointerDismissal onOpenChange={(open) => !open && askToLeave()}>
      <DialogContent
        initialFocus={body}
        className={cn(
          'max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto]',
          step === 'review' && joinedText(source.current) ? 'sm:max-w-4xl' : 'sm:max-w-xl'
        )}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{help}</DialogDescription>
        </DialogHeader>
        <div
          ref={body}
          role='group'
          aria-label={title}
          tabIndex={-1}
          className='-mx-4 flex flex-col gap-4 overflow-y-auto px-4 py-1 outline-none'
        >
          {step === 'describe' && settings.isPending && (
            <Skeleton className='h-52 w-full' role='status' aria-label='Loading' />
          )}
          {step === 'describe' && settings.isError && !settings.data && (
            <SectionLoadError error={settings.error} onRetry={() => void settings.refetch()} />
          )}
          {step !== 'review' && settings.data && !provider && (
            <div className='flex flex-col items-start gap-3'>
              <p>
                To use AI, first add your AI key in Settings. This form stays open here, so you lose
                nothing. Come back to this tab when you finish.
              </p>
              <ExternalLink href={new URL(settingsNavItem.url, window.location.origin).href}>
                Open Settings
              </ExternalLink>
              <LoadingButton
                type='button'
                variant='outline'
                loading={settings.isFetching}
                onClick={() => void settings.refetch()}
              >
                I added my key
              </LoadingButton>
            </div>
          )}
          {step === 'describe' && provider && (
            <DescribeStep
              kind={kind}
              current={source.current}
              providerName={providerName}
              description={description}
              language={language}
              error={showsMissing || description.trim() ? problem : undefined}
              disabled={isWorking}
              onDescription={setDescription}
              onLanguage={setLanguage}
            />
          )}
          {stage.step === 'questions' && (
            <QuestionsStep
              questions={stage.questions}
              answers={answers}
              disabled={isWorking}
              onAnswer={(questionId, value) =>
                setAnswers((all) => ({ ...all, [questionId]: value }))
              }
            />
          )}
          {stage.step === 'review' && (
            <ReviewStep
              kind={kind}
              current={source.current}
              passages={passages}
              notices={stage.notices}
              onPassages={setPassages}
            />
          )}
        </div>
        <DialogFooter className='sm:items-center'>
          {isWorking && (
            <p role='status' className='flex items-center gap-2 sm:mr-auto'>
              <Spinner aria-hidden />
              Working on your text… This can take a few minutes.
            </p>
          )}
          {error && (
            <Alert variant='destructive' className='sm:mr-auto sm:flex-1'>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button type='button' variant='outline' onClick={askToLeave}>
            {step === 'review' ? 'Discard' : 'Cancel'}
          </Button>
          {step === 'describe' && provider && (
            <Button type='button' disabled={isWorking} onClick={describe}>
              Continue
            </Button>
          )}
          {stage.step === 'questions' && (
            <Button
              type='button'
              disabled={isWorking}
              onClick={() => answer(stage.id, stage.questions)}
            >
              Write my text
            </Button>
          )}
          {step === 'review' && (
            <Button
              type='button'
              disabled={chosen.length === 0}
              onClick={() => {
                onUse(chosen);
                onClose();
              }}
            >
              Use this text
            </Button>
          )}
        </DialogFooter>
        <AlertModal
          {...DISCARD_TEXT[interrupted]}
          isOpen={isLeaving}
          loading={false}
          onClose={() => setIsLeaving(false)}
          onConfirm={() => isLeaving && onClose()}
        />
      </DialogContent>
    </Dialog>
  );
}
