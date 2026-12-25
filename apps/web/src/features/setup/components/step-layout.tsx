'use client';

import { useEffect, useRef } from 'react';

import { Icons } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export function StepHeading({ title, description }: { title: string; description: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className='flex flex-col gap-1'>
      <h2 ref={heading} tabIndex={-1} className='text-base font-medium outline-none'>
        {title}
      </h2>
      <p className='text-muted-foreground text-sm'>{description}</p>
    </div>
  );
}

export function StepError({ title, message }: { title: string; message: string | null }) {
  if (!message) return null;
  return (
    <Alert variant='destructive'>
      <Icons.alertCircle />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className='break-words'>{message}</AlertDescription>
    </Alert>
  );
}

export function StepActions({ children }: { children: React.ReactNode }) {
  return (
    <div className='flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end'>
      {children}
    </div>
  );
}
