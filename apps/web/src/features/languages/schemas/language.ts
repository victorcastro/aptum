import * as z from 'zod';

import { AddLanguageBody } from '@/lib/api/generated/zod/profile/profile.zod';

export const languageFormSchema = AddLanguageBody.extend({
  language_code: z.string().regex(/^[a-z]{2}$/, 'Select a language'),
  proficiency: z.string('Select a proficiency level').min(1, 'Select a proficiency level')
});

export type LanguageFormInput = z.input<typeof languageFormSchema>;
export type LanguageFormValues = z.output<typeof languageFormSchema>;
