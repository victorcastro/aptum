import type { CompanyRead, CompanySummary } from '@/lib/api/generated/models';
import type { CompanyFormInput } from '../schemas/company';

export type CompanyOption = CompanySummary & Partial<Pick<CompanyRead, 'can_edit'>>;

export function canEditCompany(company: CompanyOption | null | undefined): boolean {
  return company?.can_edit === true;
}

export function toCompanyFormValues(company: CompanySummary): CompanyFormInput {
  return {
    name: company.name,
    industry_id: company.industry?.id ?? null,
    city: company.city,
    country_code: company.country_code,
    website: company.website,
    is_consultancy: company.is_consultancy
  };
}
