import type * as z from 'zod';

import { AddCertificationBody } from '@/lib/api/generated/zod/profile/profile.zod';
import { httpUrlSchema, isChronological, monthSchema, requiredText } from '@/lib/schemas';

export const certificationFormSchema = AddCertificationBody.extend({
  name: requiredText('Enter the certification name').max(255, 'Use at most 255 characters'),
  issuing_organization: requiredText('Enter who issued it').max(255, 'Use at most 255 characters'),
  issue_date: monthSchema.nullish(),
  expiration_date: monthSchema.nullish(),
  credential_url: httpUrlSchema.nullish()
}).refine((values) => isChronological(values.issue_date, values.expiration_date), {
  path: ['expiration_date'],
  message: 'The expiration month cannot be before the issue month'
});

export type CertificationFormInput = z.input<typeof certificationFormSchema>;
export type CertificationFormValues = z.output<typeof certificationFormSchema>;
