import * as z from 'zod';

import { AddExperienceBody } from '@/lib/api/generated/zod/profile/profile.zod';
import { countryCodeSchema, isChronological, monthSchema, requiredText } from '@/lib/schemas';
import {
  MAX_RESPONSIBILITIES,
  MAX_RESPONSIBILITY_LENGTH,
  cleanResponsibilities,
  responsibilityLength
} from '../lib/responsibilities';

export const experienceFormSchema = AddExperienceBody.extend({
  position: requiredText('Enter your position'),
  employer_id: z.int('Select the employer'),
  location_country_code: countryCodeSchema.nullish(),
  start_date: monthSchema,
  functions: z
    .array(
      z
        .string()
        .refine(
          (text) => responsibilityLength(text) <= MAX_RESPONSIBILITY_LENGTH,
          `Use at most ${MAX_RESPONSIBILITY_LENGTH} characters`
        )
    )
    .max(MAX_RESPONSIBILITIES, `Add at most ${MAX_RESPONSIBILITIES} responsibilities`)
    .transform(cleanResponsibilities)
    .optional()
})
  .refine((values) => isChronological(values.start_date, values.end_date), {
    path: ['end_date'],
    message: 'The end month cannot be before the start month'
  })
  .refine((values) => values.client_id == null || values.client_id !== values.employer_id, {
    path: ['client_id'],
    message: 'The client must be a different company than the employer'
  });

export type ExperienceFormInput = z.input<typeof experienceFormSchema>;
export type ExperienceFormValues = z.output<typeof experienceFormSchema>;
