import { guardCvChange } from '@/features/auth/lib/account-change-guard';
import { reloadForCvChange } from '@/lib/auth/session-client';
import { cvPath } from '@/lib/cvs/paths';
import type { CVSummary } from '@/lib/api/generated/models';

type Target = Pick<CVSummary, 'id'>;

export function openCv({ id }: Target): void {
  reloadForCvChange(id, null, cvPath(id));
}

export function switchCv(cv: Target): void {
  guardCvChange(() => openCv(cv), 'Switch anyway');
}
