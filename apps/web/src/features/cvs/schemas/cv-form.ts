import * as z from 'zod';

import { CreateMyCvBody, createMyCvBodyNameMax } from '@/lib/api/generated/zod/cvs/cvs.zod';
import { requiredText } from '@/lib/schemas';

export const cvFormSchema = CreateMyCvBody.pick({ name: true }).extend({
  name: requiredText('Enter the CV name').max(
    createMyCvBodyNameMax,
    `Use ${createMyCvBodyNameMax} characters or fewer`
  ),
  source: z.string()
});

export type CvFormInput = z.input<typeof cvFormSchema>;
export type CvFormValues = z.output<typeof cvFormSchema>;
