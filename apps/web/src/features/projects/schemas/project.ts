import type * as z from 'zod';

import { AddProjectBody } from '@/lib/api/generated/zod/profile/profile.zod';
import { httpUrlSchema, isChronological, monthSchema, requiredText } from '@/lib/schemas';

export const projectFormSchema = AddProjectBody.extend({
  name: requiredText('Enter the project name').max(255, 'Use at most 255 characters'),
  url: httpUrlSchema.nullish(),
  start_date: monthSchema.nullish(),
  end_date: monthSchema.nullish()
}).refine((values) => isChronological(values.start_date, values.end_date), {
  path: ['end_date'],
  message: 'The end month cannot be before the start month'
});

export type ProjectFormInput = z.input<typeof projectFormSchema>;
export type ProjectFormValues = z.output<typeof projectFormSchema>;
