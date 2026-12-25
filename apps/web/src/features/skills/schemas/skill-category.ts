import * as z from 'zod';

import {
  CreateMySkillCategoryBody,
  createMySkillCategoryBodyNameMax
} from '@/lib/api/generated/zod/profile/profile.zod';
import { requiredText } from '@/lib/schemas';

export const skillCategorySchema = CreateMySkillCategoryBody.extend({
  name: requiredText('Enter the category name').max(
    createMySkillCategoryBodyNameMax,
    `Use ${createMySkillCategoryBodyNameMax} characters or fewer`
  )
});

export type SkillCategoryInput = z.input<typeof skillCategorySchema>;
export type SkillCategoryValues = z.output<typeof skillCategorySchema>;
