import type { CurrentUserRead, CVSummary } from '@/lib/api/generated/models';
import { adminFixture, cvFixture, cvSummary } from '@/test/fixtures';
import { json, stubFetch, type Routes } from '@/test/http';

export const main = cvSummary(1, 'Main', true);
export const backend = cvSummary(2, 'Backend');

interface Setup {
  user?: CurrentUserRead;
  cvs?: CVSummary[];
  current?: CVSummary;
  routes?: Routes;
}

export function stubCvs({
  user = adminFixture,
  cvs = [main, backend],
  current = main,
  routes
}: Setup = {}) {
  return stubFetch({
    'GET /api/proxy/users/me': () => json(user),
    'GET /api/proxy/cvs': () => json(cvs),
    'GET /api/proxy/cvs/current': () =>
      json({
        ...cvFixture,
        id: current.id,
        name: current.name,
        is_default: current.is_default
      }),
    ...routes
  });
}
