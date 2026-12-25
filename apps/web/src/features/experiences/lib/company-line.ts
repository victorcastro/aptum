import type { CompanySummary } from '@/lib/api/generated/models';

type CompanyName = Pick<CompanySummary, 'name'>;

export function companyLine(employer: CompanyName, client?: CompanyName | null): string {
  return client ? `${client.name} (via ${employer.name})` : employer.name;
}
