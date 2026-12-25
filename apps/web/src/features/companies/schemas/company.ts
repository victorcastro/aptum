import type * as z from 'zod';

import { CreateCompanyBody } from '@/lib/api/generated/zod/companies/companies.zod';
import { countryCodeSchema, requiredText } from '@/lib/schemas';

export const companyFormSchema = CreateCompanyBody.extend({
  name: requiredText('Enter the company name'),
  country_code: countryCodeSchema.nullish()
});

export type CompanyFormInput = z.input<typeof companyFormSchema>;
export type CompanyFormValues = z.output<typeof companyFormSchema>;
