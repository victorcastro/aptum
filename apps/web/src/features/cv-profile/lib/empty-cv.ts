import type { ProfileRead } from '@/lib/api/generated/models';

export function isEmptyCv(profile: ProfileRead): boolean {
  const texts = [
    profile.headline,
    profile.summary,
    profile.contact_email,
    profile.phone,
    profile.based_in
  ];
  const lists = [
    profile.links,
    profile.experiences,
    profile.educations,
    profile.languages,
    profile.skills,
    profile.certifications,
    profile.projects
  ];
  return !texts.some((text) => text?.trim()) && !lists.some((list) => list?.length);
}
