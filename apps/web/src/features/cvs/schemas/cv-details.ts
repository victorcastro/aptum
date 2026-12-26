import * as z from 'zod';

import { WorkPreference } from '@/lib/api/generated/models';
import { UpdateMyCvBody } from '@/lib/api/generated/zod/cvs/cvs.zod';
import {
  countryCodeSchema,
  emailSchema,
  hostUrlSchema,
  httpUrlSchema,
  phoneSchema
} from '@/lib/schemas';

export const linkedinUrlSchema = hostUrlSchema(
  'linkedin.com',
  'Enter a LinkedIn URL, e.g. https://www.linkedin.com/in/your-name'
);
export const githubUrlSchema = hostUrlSchema(
  'github.com',
  'Enter a GitHub URL, e.g. https://github.com/your-name'
);

export const cvDetailsSchema = UpdateMyCvBody.omit({
  links: true
}).extend({
  contact_email: emailSchema.nullish(),
  phone: phoneSchema.nullish(),
  based_in: countryCodeSchema.nullish(),
  portfolio_url: httpUrlSchema.nullish(),
  portfolio_visible: z.boolean().optional(),
  linkedin_url: linkedinUrlSchema.nullish(),
  linkedin_visible: z.boolean().optional(),
  github_url: githubUrlSchema.nullish(),
  github_visible: z.boolean().optional(),
  work_authorization_country: countryCodeSchema.nullish(),
  available_immediately: z.boolean('Choose yes or no').optional(),
  work_preferences: z.array(z.enum(WorkPreference)).optional()
});

export type CvDetailsInput = z.input<typeof cvDetailsSchema>;
export type CvDetailsValues = z.output<typeof cvDetailsSchema>;

export const aboutFormSchema = cvDetailsSchema.pick({
  summary: true,
  target_role: true
});

export const linksFormSchema = cvDetailsSchema.pick({
  portfolio_url: true,
  portfolio_visible: true,
  linkedin_url: true,
  linkedin_visible: true,
  github_url: true,
  github_visible: true
});

export const availabilityFormSchema = cvDetailsSchema.pick({
  based_in: true,
  timezone_label: true,
  work_authorization: true,
  work_authorization_country: true,
  work_preferences: true,
  available_immediately: true
});

export const identityFormSchema = cvDetailsSchema.pick({
  first_name: true,
  last_name: true,
  headline: true,
  contact_email: true,
  phone: true,
  portfolio_url: true,
  portfolio_visible: true,
  linkedin_url: true,
  linkedin_visible: true,
  github_url: true,
  github_visible: true,
  based_in: true,
  timezone_label: true,
  work_authorization: true,
  work_authorization_country: true,
  work_preferences: true,
  available_immediately: true
});
