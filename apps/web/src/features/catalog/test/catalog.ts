import type { CompanyRead, CurrentUserRead } from '@/lib/api/generated/models';
import { companySummary, countriesFixture } from '@/test/fixtures';
import { json, stubFetch, type Routes } from '@/test/http';

export const acme: CompanyRead = { ...companySummary(7, 'Acme'), can_edit: true };

export const globex: CompanyRead = { ...acme, id: 8, name: 'Globex' };

export function asUser(user: CurrentUserRead, routes: Routes = {}) {
  return stubFetch({
    'GET /api/proxy/users/me': () => json(user),
    'GET /api/proxy/commons/countries': () => json(countriesFixture),
    'GET /api/proxy/companies/industries': () => json([]),
    ...routes
  });
}
