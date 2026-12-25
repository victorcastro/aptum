import { guardProfileChange } from '@/features/auth/lib/account-change-guard';
import { reloadForProfileChange } from '@/features/auth/lib/session-client';
import { HOME_PATH } from '@/lib/auth/constants';
import type { ProfileSummary } from '@/lib/api/generated/models';

type Target = Pick<ProfileSummary, 'id' | 'name'>;

export function openProfile({ id, name }: Target): void {
  reloadForProfileChange(id, `Switched to ${name}\nYou are now working on this CV.`, HOME_PATH);
}

export function switchProfile(profile: Target): void {
  guardProfileChange(() => openProfile(profile), 'Switch anyway');
}
