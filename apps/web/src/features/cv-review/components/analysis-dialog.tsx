'use client';

import { useEffect, useId, useRef, useState } from 'react';

import { Icons } from '@/components/icons';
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
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { AiUnavailable } from '@/features/ai-settings/components/ai-unavailable';
import { useFreshAiSettings } from '@/features/ai-settings/hooks/use-fresh-ai-settings';
import { aiStatus, usableProvider } from '@/features/ai-settings/lib/ai-status';
import { providerName } from '@/features/ai-settings/schemas/ai-settings';
import { TextLanguageField } from '@/features/ai-writing/components/text-language-field';
import { suggestedLanguage } from '@/features/ai-writing/lib/text-improvement';
import { useStoreCurrentCv } from '@/features/cvs/hooks/use-current-cv';
import { useLeaveWarning } from '@/hooks/use-leave-warning';
import { errorMessage } from '@/lib/api/errors';
import { ApiError } from '@/lib/api/fetcher';
import { analyseCv, cancelCvAnalysis } from '@/lib/api/generated/endpoints/cv-review/cv-review';
import { updateMyCv } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CVRead } from '@/lib/api/generated/models';
import type { StoredAnalysis } from '../hooks/use-stored-analysis';

const MAX_ROLE_LENGTH = 255;

function cancelAnalysis() {
  cancelCvAnalysis().catch((error: unknown) =>
    console.error('[cv-review] could not cancel the review', error)
  );
}

interface AnalysisDialogProps {
  cv: CVRead;
  suggestedRole: string | null;
  isWorking: boolean;
  finalFocus: () => HTMLElement | boolean;
  onWorkingChange: (isWorking: boolean) => void;
  onDone: (analysis: StoredAnalysis) => void;
  onClose: () => void;
}

export function AnalysisDialog({
  cv,
  suggestedRole,
  isWorking,
  finalFocus,
  onWorkingChange,
  onDone,
  onClose
}: AnalysisDialogProps) {
  const id = useId();
  const savedRole = cv.target_role?.trim();
  const [role, setRole] = useState(suggestedRole ?? '');
  const [roleError, setRoleError] = useState<string>();
  const [language, setLanguage] = useState(suggestedLanguage);
  const [isLeaving, setIsLeaving] = useState(false);
  const [error, setError] = useState<string>();
  const settings = useFreshAiSettings();
  const storeCurrentCv = useStoreCurrentCv();
  const request = useRef<AbortController>(null);
  const isAnalysing = useRef(false);
  const body = useRef<HTMLDivElement>(null);
  const roleInput = useRef<HTMLInputElement>(null);
  const provider = usableProvider(settings.data);
  const status = settings.data && aiStatus(settings.data);

  useLeaveWarning(isWorking);
  useEffect(
    () => () => {
      request.current?.abort();
      if (isAnalysing.current) cancelAnalysis();
    },
    []
  );

  const analyse = async (signal: AbortSignal, targetRole: string) => {
    let reviewed = cv;
    if (!savedRole) {
      reviewed = await updateMyCv({ target_role: targetRole }, { signal });
      signal.throwIfAborted();
      storeCurrentCv(reviewed);
    }
    isAnalysing.current = true;
    const result = await analyseCv({ language }, { signal });
    return { result, targetRole, language, cv: reviewed };
  };

  const start = async () => {
    const targetRole = savedRole || role.trim();
    if (!targetRole) {
      setRoleError('Write the job you want.');
      roleInput.current?.focus();
      return;
    }
    const { signal } = (request.current = new AbortController());
    setError(undefined);
    onWorkingChange(true);
    body.current?.focus();
    try {
      const analysis = await analyse(signal, targetRole);
      if (signal.aborted) return;
      isAnalysing.current = false;
      onDone(analysis);
    } catch (failure) {
      if (signal.aborted) return;
      isAnalysing.current = false;
      onWorkingChange(false);
      setIsLeaving(false);
      setError(errorMessage(failure, 'Could not review your CV. Try again.'));
      if (failure instanceof ApiError && failure.status === 400) void settings.refetch();
    }
  };

  const askToLeave = () => (isWorking ? setIsLeaving(true) : onClose());

  return (
    <Dialog open disablePointerDismissal onOpenChange={(open) => !open && askToLeave()}>
      <DialogContent
        initialFocus={body}
        finalFocus={finalFocus}
        className='max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-xl'
      >
        <DialogHeader>
          <DialogTitle>Review with AI</DialogTitle>
          <DialogDescription>
            AI compares your CV with the job you want and tells you what to improve first.
          </DialogDescription>
        </DialogHeader>
        <div
          ref={body}
          role='group'
          aria-label='Review with AI'
          tabIndex={-1}
          className='-mx-4 flex flex-col gap-4 overflow-y-auto px-4 py-1 outline-none'
        >
          {settings.isPending && (
            <Skeleton className='h-52 w-full' role='status' aria-label='Loading' />
          )}
          {settings.isError && !settings.data && (
            <SectionLoadError error={settings.error} onRetry={() => void settings.refetch()} />
          )}
          {(status === 'missing' || status === 'off') && (
            <AiUnavailable
              reason={status}
              isChecking={settings.isFetching}
              onCheck={() => void settings.refetch()}
            />
          )}
          {provider && (
            <>
              <p>
                The texts of your CV and the job you want are sent to {providerName(provider)}, your
                AI provider, which charges you for it. We try to hide your name and contact details,
                but check that your texts do not include private data.
              </p>
              {savedRole ? (
                <p>
                  The job you want: <span className='font-medium'>{savedRole}</span>. You can change
                  it in About.
                </p>
              ) : (
                <Field data-invalid={Boolean(roleError)}>
                  <FieldLabel htmlFor={`${id}-role`}>What job do you want?</FieldLabel>
                  <Input
                    ref={roleInput}
                    id={`${id}-role`}
                    value={role}
                    placeholder='Store manager'
                    maxLength={MAX_ROLE_LENGTH}
                    autoComplete='off'
                    disabled={isWorking}
                    aria-invalid={Boolean(roleError)}
                    aria-describedby={`${id}-role-help`}
                    onChange={(event) => {
                      setRole(event.target.value);
                      setRoleError(undefined);
                    }}
                  />
                  <FieldDescription id={`${id}-role-help`}>
                    It is saved as your target role. It is private and never printed on your CV.
                  </FieldDescription>
                  <FieldError errors={[roleError ? { message: roleError } : undefined]} />
                </Field>
              )}
              <TextLanguageField
                label='Language of the review'
                value={language}
                disabled={isWorking}
                onChange={setLanguage}
              />
            </>
          )}
        </div>
        <DialogFooter className='sm:items-center'>
          {isWorking && (
            <p role='status' className='flex items-center gap-2 sm:mr-auto'>
              <Spinner aria-hidden />
              Working… This can take up to 4 minutes.
            </p>
          )}
          {error && (
            <Alert variant='destructive' className='sm:mr-auto sm:flex-1'>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button type='button' variant='outline' onClick={askToLeave}>
            Cancel
          </Button>
          {provider && (
            <Button
              type='button'
              variant='ai-solid'
              disabled={isWorking}
              onClick={() => void start()}
            >
              <Icons.sparkles aria-hidden />
              Start review
            </Button>
          )}
        </DialogFooter>
        <AlertModal
          title='Stop this review?'
          description='Your AI provider may still charge you. Starting again is charged again.'
          confirmLabel='Stop review'
          isOpen={isLeaving}
          loading={false}
          onClose={() => setIsLeaving(false)}
          onConfirm={() => isLeaving && onClose()}
        />
      </DialogContent>
    </Dialog>
  );
}
