import { findLink } from '@/features/cvs/lib/links';
import { LinkKind, type CVRead } from '@/lib/api/generated/models';
import { visibleRows } from './cv-entries';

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

export function completenessChecks(cv: CVRead): CompletenessCheck[] {
  const experiences = visibleRows(cv.experiences);
  const skills = cv.skills ?? [];
  return [
    {
      id: 'identity',
      label: 'Name and headline',
      done: Boolean(cv.first_name && cv.last_name && cv.headline),
      target: 'identity'
    },
    {
      id: 'summary',
      label: 'Professional summary',
      done: Boolean(cv.summary?.trim()),
      target: 'about'
    },
    {
      id: 'contact',
      label: 'Contact email and location',
      done: Boolean(cv.contact_email && cv.based_in),
      target: 'contact'
    },
    {
      id: 'linkedin',
      label: 'LinkedIn URL',
      done: Boolean(findLink(cv.links, LinkKind.linkedin)),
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
      done: visibleRows(cv.educations).length > 0,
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
      done: visibleRows(cv.languages).length > 0,
      target: 'languages'
    }
  ];
}
