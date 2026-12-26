import type { CVRead } from '@/lib/api/generated/models';

export function isEmptyCv(cv: CVRead): boolean {
  const texts = [cv.headline, cv.summary, cv.contact_email, cv.phone, cv.based_in];
  const lists = [
    cv.links,
    cv.experiences,
    cv.educations,
    cv.languages,
    cv.skills,
    cv.certifications,
    cv.projects
  ];
  return !texts.some((text) => text?.trim()) && !lists.some((list) => list?.length);
}
