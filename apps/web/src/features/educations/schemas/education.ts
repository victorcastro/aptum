import * as z from 'zod';

import { AddEducationBody } from '@/lib/api/generated/zod/profile/profile.zod';
import { countryCodeSchema, requiredText } from '@/lib/schemas';

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;

const yearSchema = z
  .int('Use a whole year, e.g. 2020')
  .min(MIN_YEAR, `Use a year from ${MIN_YEAR} to ${MAX_YEAR}`)
  .max(MAX_YEAR, `Use a year from ${MIN_YEAR} to ${MAX_YEAR}`);

export const educationFormSchema = AddEducationBody.extend({
  institution: requiredText('Enter the institution'),
  degree_id: z.int('Select the degree'),
  location_country_code: countryCodeSchema.nullish(),
  start_year: yearSchema.nullish(),
  end_year: yearSchema.nullish()
}).refine(
  (values) =>
    values.start_year == null || values.end_year == null || values.end_year >= values.start_year,
  { path: ['end_year'], message: 'The end year cannot be before the start year' }
);

export type EducationFormInput = z.input<typeof educationFormSchema>;
export type EducationFormValues = z.output<typeof educationFormSchema>;
