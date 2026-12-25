import { findLink } from '@/features/profile/lib/links';
import { LinkKind, type ProfileRead } from '@/lib/api/generated/models';
import { visibleRows } from './cv-profile';

export type CompletenessTarget =
  | 'identity'
  | 'contact'
  | 'links'
  | 'about'
  | 'experience'
  | 'experience-list'
  | 'education'
  | 'skills'
  | 'languages';

export interface CompletenessCheck {
  id: string;
  label: string;
  done: boolean;
  target: CompletenessTarget;
}

const MIN_SKILLS = 5;

export function completenessChecks(profile: ProfileRead): CompletenessCheck[] {
  const experiences = visibleRows(profile.experiences);
  const skills = profile.skills ?? [];
  return [
    {
      id: 'identity',
      label: 'Name and headline',
      done: Boolean(profile.first_name && profile.last_name && profile.headline),
      target: 'identity'
    },
    {
      id: 'summary',
      label: 'Professional summary',
      done: Boolean(profile.summary?.trim()),
      target: 'about'
    },
    {
      id: 'contact',
      label: 'Contact email and location',
      done: Boolean(profile.contact_email && profile.based_in),
      target: 'contact'
    },
    {
      id: 'linkedin',
      label: 'LinkedIn URL',
      done: Boolean(findLink(profile.links, LinkKind.linkedin)),
      target: 'links'
    },
    {
      id: 'experience',
      label: 'At least one experience',
      done: experiences.length > 0,
      target: 'experience'
    },
    {
      id: 'experience-details',
      label: 'Achievements on every experience',
      done:
        experiences.length > 0 &&
        experiences.every(
          (experience) => Boolean(experience.description) || (experience.functions?.length ?? 0) > 0
        ),
      target: 'experience-list'
    },
    {
      id: 'education',
      label: 'Education',
      done: visibleRows(profile.educations).length > 0,
      target: 'education'
    },
    {
      id: 'skills',
      label: `At least ${MIN_SKILLS} skills`,
      done: skills.length >= MIN_SKILLS,
      target: 'skills'
    },
    {
      id: 'languages',
      label: 'Languages',
      done: visibleRows(profile.languages).length > 0,
      target: 'languages'
    }
  ];
}
