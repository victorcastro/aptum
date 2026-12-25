'use client';

import { useEffect } from 'react';

const dirtySources = new Set<symbol>();

export function hasUnsavedChanges(): boolean {
  return dirtySources.size > 0;
}

export function useUnsavedChanges(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;
    const source = Symbol('unsaved-changes');
    dirtySources.add(source);
    return () => {
      dirtySources.delete(source);
    };
  }, [dirty]);
}
