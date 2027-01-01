import type { ReviewSection } from '@/lib/api/generated/models';

export const sectionId = (section: ReviewSection) => `cv-${section}`;
