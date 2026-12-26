import { guardProfileChange } from '@/features/auth/lib/account-change-guard';
import { reloadForProfileChange } from '@/features/auth/lib/session-client';
import { cvPath } from '@/lib/profile/paths';
import type { ProfileSummary } from '@/lib/api/generated/models';

type Target = Pick<ProfileSummary, 'id'>;

export function openProfile({ id }: Target): void {
  reloadForProfileChange(id, null, cvPath(id));
}

export function switchProfile(profile: Target): void {
  guardProfileChange(() => openProfile(profile), 'Switch anyway');
}
