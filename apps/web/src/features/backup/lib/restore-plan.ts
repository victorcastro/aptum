import type {
  BackupProfilePreview,
  ProfileSummary,
  RestoreChoice
} from '@/lib/api/generated/models';
import { MAX_PROFILES } from '@/lib/profile/constants';

export type Target = string;

export function replacesCv(target: Target): boolean {
  return target !== 'add' && target !== 'skip';
}

export interface Choice {
  target: Target;
  name: string;
}

export function suggestedChoice(preview: BackupProfilePreview): Choice {
  const target =
    preview.suggested_action === 'replace' && preview.suggested_profile_id !== null
      ? preview.suggested_profile_id
      : preview.suggested_action === 'add'
        ? 'add'
        : 'skip';
  return { target, name: preview.suggested_name };
}

export function retarget(preview: BackupProfilePreview, target: Target): Choice {
  return { target, name: replacesCv(target) ? preview.name : preview.suggested_name };
}

export function finalCount(choices: Choice[], profiles: ProfileSummary[]): number {
  return profiles.length + choices.filter((choice) => choice.target === 'add').length;
}

function comparable(name: string): string {
  return name.normalize('NFKD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function choiceErrors(
  choices: Choice[],
  profiles: ProfileSummary[]
): Array<string | undefined> {
  const targets = choices.map((choice) => choice.target);
  const kept = profiles.filter((profile) => !targets.includes(profile.id));
  return choices.map((choice, index) => {
    if (choice.target === 'skip') return undefined;
    if (replacesCv(choice.target) && targets.indexOf(choice.target) !== index) {
      return 'Another CV of the backup already replaces this one';
    }
    const name = comparable(choice.name);
    if (!name) return 'Enter a name';
    const repeated =
      kept.some((profile) => comparable(profile.name) === name) ||
      choices.some(
        (other, position) =>
          position < index && other.target !== 'skip' && comparable(other.name) === name
      );
    return repeated ? 'Another CV has this name' : undefined;
  });
}

export function isOverLimit(choices: Choice[], profiles: ProfileSummary[]): boolean {
  return finalCount(choices, profiles) > MAX_PROFILES;
}

export function toRestoreChoices(choices: Choice[]): RestoreChoice[] {
  return choices.flatMap(({ target, name }, index): RestoreChoice[] => {
    if (target === 'skip') return [];
    if (target === 'add') return [{ index, action: 'add', name: name.trim() }];
    return [{ index, action: 'replace', name: name.trim(), replace_profile_id: target }];
  });
}
