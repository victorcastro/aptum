import * as z from 'zod';

import { AddSkillBody } from '@/lib/api/generated/zod/profile/profile.zod';

export const skillFormSchema = AddSkillBody.extend({
  skill_id: z.int('Select a skill')
});

export type SkillFormInput = z.input<typeof skillFormSchema>;
export type SkillFormValues = z.output<typeof skillFormSchema>;
