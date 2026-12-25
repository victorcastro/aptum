'use client';

import { useEffect, useRef } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { Progress } from '@/components/ui/progress';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import type { ProfileRead } from '@/lib/api/generated/models';

export interface GuideNavigation {
  position: number;
  total: number;
  onBack?: () => void;
  onNext: () => void;
}

export interface GuideStepProps {
  profile: ProfileRead;
  navigation: GuideNavigation;
}

interface GuideStepFormProps {
  title: string;
  description: string;
  navigation: GuideNavigation;
  isSubmitting: boolean;
  dirty: boolean;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => Promise<void>;
  children: React.ReactNode;
}

export function GuideStepForm({
  title,
  description,
  navigation: { position, total, onBack, onNext },
  isSubmitting,
  dirty,
  onSubmit,
  children
}: GuideStepFormProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  useUnsavedChanges(dirty);

  return (
    <Card className='mx-auto w-full max-w-xl'>
      <CardContent>
        <form
          noValidate
          onSubmit={(event) => void onSubmit(event)}
          className='flex flex-col gap-6 sm:p-2'
        >
          <Progress value={position} max={total} aria-label='Guide progress'>
            <span className='text-muted-foreground text-sm'>
              Step {position} of {total}
            </span>
          </Progress>
          <div className='flex flex-col gap-1'>
            <h1 ref={heading} tabIndex={-1} className='text-xl font-semibold outline-none'>
              {title}
            </h1>
            <p className='text-muted-foreground text-sm'>{description}</p>
          </div>
          <FieldGroup className='gap-4'>{children}</FieldGroup>
          <div className='flex items-center gap-2'>
            {onBack && (
              <Button type='button' variant='outline' disabled={isSubmitting} onClick={onBack}>
                Back
              </Button>
            )}
            <Button
              type='button'
              variant='ghost'
              className='ml-auto'
              disabled={isSubmitting}
              onClick={onNext}
            >
              Skip
            </Button>
            <LoadingButton type='submit' loading={isSubmitting}>
              {position === total ? 'Finish' : 'Continue'}
            </LoadingButton>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
