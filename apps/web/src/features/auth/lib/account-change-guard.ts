import { hasUnsavedChanges } from '@/hooks/use-unsaved-changes';

export type PendingAccountChange = {
  description: string;
  confirmLabel: string;
  run: () => void;
};

let pending: PendingAccountChange | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribePendingAccountChange(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPendingAccountChange(): PendingAccountChange | null {
  return pending;
}

function ask(description: string, confirmLabel: string, run: () => void): void {
  pending = { description, confirmLabel, run };
  emit();
}

export function guardProfileChange(run: () => void, confirmLabel = 'Continue anyway'): void {
  if (hasUnsavedChanges()) {
    ask('This tab has unsaved changes. They will be lost.', confirmLabel, run);
  } else run();
}

export function resolvePendingAccountChange(confirmed: boolean): void {
  const change = pending;
  pending = null;
  emit();
  if (confirmed && change) change.run();
}
