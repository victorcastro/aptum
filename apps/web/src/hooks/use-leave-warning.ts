'use client';

import { useEffect } from 'react';

import { useUnsavedChanges } from './use-unsaved-changes';

function warnBeforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault();
}

export function useLeaveWarning(active: boolean): void {
  useUnsavedChanges(active);

  useEffect(() => {
    if (!active) return;
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [active]);
}
