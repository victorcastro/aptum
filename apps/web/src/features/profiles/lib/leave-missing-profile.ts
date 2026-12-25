import { toast } from 'sonner';

import { reloadForProfileChange } from '@/features/auth/lib/session-client';
import { hasUnsavedChanges } from '@/hooks/use-unsaved-changes';

const TOAST_ID = 'profile-gone';
const REPEATED_TOAST_DELAY_MS = 50;

function dismissRepeated(message: string): void {
  for (const item of toast.getToasts()) {
    if (item.id !== TOAST_ID && 'title' in item && item.title === message) toast.dismiss(item.id);
  }
}

export function leaveMissingProfile(message: string): void {
  const leave = () => reloadForProfileChange(null, `${message}\nThis is your default CV.`);
  if (!hasUnsavedChanges()) {
    leave();
    return;
  }
  toast.warning(message, {
    id: TOAST_ID,
    description: 'This tab has unsaved changes. Copy what you need before you leave.',
    duration: Infinity,
    action: { label: 'Open default CV', onClick: leave }
  });
  setTimeout(() => dismissRepeated(message), REPEATED_TOAST_DELAY_MS);
}
