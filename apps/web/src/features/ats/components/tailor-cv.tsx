'use client';

import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { toast } from 'sonner';

import { Icons } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@/components/ui/empty';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { trackEvent } from '@/lib/analytics';
import { errorMessage, fieldErrors } from '@/lib/api/errors';
import { atsCvReport, exportAtsCv } from '@/lib/api/generated/endpoints/cv-export/cv-export';
import type { ATSReport } from '@/lib/api/generated/models';
import { downloadBlob } from '@/lib/download';
import { JOB_DESCRIPTION_MAX_LENGTH } from '../constants';
import { AtsReport } from './ats-report';

export function jobDescriptionLength(text: string) {
  return [...text.trim()].length;
}

function toRequestBody(text: string) {
  const job_description = text.trim();
  return { job_description: job_description === '' ? null : job_description };
}

function OtherFieldErrors({ errors }: { errors: Record<string, string> }) {
  const entries = Object.entries(errors).filter(([field]) => field !== 'job_description');
  if (entries.length === 0) return null;
  return (
    <Alert variant='destructive'>
      <Icons.alertCircle />
      <AlertTitle>The request was not accepted</AlertTitle>
      <AlertDescription>
        <ul className='list-disc pl-5'>
          {entries.map(([field, message]) => (
            <li key={field}>
              <span className='font-medium'>{field}</span>: {message}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

export function TailorCv() {
  const textareaId = useId();
  const descriptionId = useId();
  const [text, setText] = useState('');
  useUnsavedChanges(text.trim().length > 0);
  const [analyzed, setAnalyzed] = useState<{ text: string; report: ATSReport } | null>(null);

  const analyze = useMutation({
    mutationFn: (jobDescription: string) => atsCvReport(toRequestBody(jobDescription)),
    onSuccess: (report, jobDescription) => {
      setAnalyzed({ text: jobDescription, report });
      trackEvent('cv_tailor_analyze');
    }
  });

  const download = useMutation({
    mutationFn: (jobDescription: string) => exportAtsCv(toRequestBody(jobDescription)),
    onSuccess: (blob) => {
      downloadBlob(blob);
      trackEvent('cv_download', { format: 'pdf', source: 'tailor' });
    },
    onError: (error) => {
      if (Object.keys(fieldErrors(error)).length === 0) {
        toast.error(errorMessage(error, 'Could not generate the CV'));
      }
    }
  });

  const runAnalyze = () => {
    download.reset();
    analyze.mutate(text);
  };

  const runDownload = () => {
    analyze.reset();
    download.mutate(text);
  };

  const changeText = (next: string) => {
    setText(next);
    if (analyze.isError) analyze.reset();
    if (download.isError) download.reset();
  };

  const length = jobDescriptionLength(text);
  const tooLong = length > JOB_DESCRIPTION_MAX_LENGTH;
  const apiErrors = fieldErrors(download.error ?? analyze.error);
  const textError = tooLong
    ? `Use at most ${JOB_DESCRIPTION_MAX_LENGTH.toLocaleString('en-US')} characters`
    : apiErrors.job_description;
  const busy = analyze.isPending || download.isPending;
  const isStale = analyzed !== null && analyzed.text.trim() !== text.trim();

  return (
    <div className='grid items-start gap-4 xl:grid-cols-[26rem_1fr]'>
      <Card className='xl:sticky xl:top-4'>
        <CardHeader>
          <CardTitle>Job description</CardTitle>
          <CardDescription>
            Paste the offer to see how your CV covers it. Skills the offer asks for are printed
            first. You can also analyze or download without one.
          </CardDescription>
        </CardHeader>
        <CardContent className='flex flex-col gap-4'>
          <Field data-invalid={Boolean(textError)}>
            <FieldLabel htmlFor={textareaId}>Job description</FieldLabel>
            <Textarea
              id={textareaId}
              value={text}
              onChange={(event) => changeText(event.target.value)}
              rows={12}
              className='max-h-[50svh] min-h-52'
              placeholder='Paste the full job description here.'
              aria-invalid={Boolean(textError)}
              aria-describedby={descriptionId}
            />
            <FieldDescription
              id={descriptionId}
              className={tooLong ? 'text-destructive tabular-nums' : 'tabular-nums'}
            >
              {length.toLocaleString('en-US')} /{' '}
              {JOB_DESCRIPTION_MAX_LENGTH.toLocaleString('en-US')} characters
            </FieldDescription>
            <FieldError>{textError}</FieldError>
          </Field>
          <OtherFieldErrors errors={apiErrors} />
          <div className='flex flex-col gap-2 sm:flex-row xl:flex-col'>
            <LoadingButton
              loading={analyze.isPending}
              disabled={busy || tooLong}
              onClick={runAnalyze}
            >
              <Icons.search />
              Analyze
            </LoadingButton>
            <LoadingButton
              variant='outline'
              loading={download.isPending}
              disabled={busy || tooLong}
              onClick={runDownload}
            >
              <Icons.download />
              Download ATS PDF
            </LoadingButton>
          </div>
        </CardContent>
      </Card>

      <div className='flex min-w-0 flex-col gap-4'>
        {analyze.isError && Object.keys(fieldErrors(analyze.error)).length === 0 && (
          <Alert variant='destructive'>
            <Icons.alertCircle />
            <AlertTitle>Could not analyze your CV</AlertTitle>
            <AlertDescription>
              {errorMessage(analyze.error)}
              <div className='mt-3'>
                <Button size='sm' variant='outline' onClick={runAnalyze}>
                  <Icons.refresh />
                  Try again
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}
        {analyze.isPending && (
          <div className='flex flex-col gap-4' role='status' aria-label='Analyzing'>
            <div className='grid gap-4 sm:grid-cols-3'>
              <Skeleton className='h-32 rounded-xl' />
              <Skeleton className='h-32 rounded-xl' />
              <Skeleton className='h-32 rounded-xl' />
            </div>
            <Skeleton className='h-64 rounded-xl' />
          </div>
        )}
        {!analyze.isPending && analyzed && (
          <>
            {isStale && (
              <Alert>
                <Icons.info />
                <AlertDescription>
                  The job description changed since this analysis. Press Analyze to refresh it.
                </AlertDescription>
              </Alert>
            )}
            <AtsReport report={analyzed.report} />
          </>
        )}
        {!analyze.isPending && !analyzed && !analyze.isError && (
          <Empty className='border'>
            <EmptyHeader>
              <EmptyMedia variant='icon'>
                <Icons.sparkles />
              </EmptyMedia>
              <EmptyTitle>No analysis yet</EmptyTitle>
              <EmptyDescription>
                Press Analyze to see page count, years of experience, keyword coverage and what to
                improve.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </div>
    </div>
  );
}
