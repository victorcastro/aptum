'use client';

import { useEffect, useState } from 'react';

import { findUnsavedChanges, unsavedChangesWarning } from '@/lib/auth/session-client';

export function useUnsavedChangesWarning(open: boolean): string | null {
  const [warning, setWarning] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void findUnsavedChanges().then((tabs) => {
      if (!cancelled) setWarning(unsavedChangesWarning(tabs));
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  return open ? warning : null;
}

export function withWarning(description: string, warning: string | null): string {
  return warning ? `${description} ${warning}` : description;
}
