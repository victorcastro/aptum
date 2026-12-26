import type { ATSReport } from '@/lib/api/generated/models';
import { KNOWN_WARNING_CODES } from '../lib/warnings';

export const reportFixture: ATSReport = {
  page_count: 2,
  years_of_experience: { total: 14, by_area: { backend: 3, ai: 3, robotics: 1 } },
  skills: [
    { category: 'LLMs & AI', names: ['RAG', 'OpenAI API'] },
    { category: 'Backend', names: ['Python', 'FastAPI'] }
  ],
  warnings: [
    ...KNOWN_WARNING_CODES.map((code) => ({
      code,
      message: `Message for ${code}.`,
      section: code === 'missing_summary' ? 'summary' : 'experience',
      item: 'Backend Engineer - Contoso Bank (via Acme Consulting)',
      text: code === 'missing_metric' ? 'Migrated batch jobs to Docker on AWS.' : null,
      suggestion:
        code === 'missing_metric'
          ? 'Add a metric: users, requests, time saved, cost saved or % improvement.'
          : null
    })),
    {
      code: 'missing_metric',
      message: 'Bullet has no number or measurable outcome.',
      section: 'experience',
      item: 'Data Engineer - Fabrikam',
      text: 'Built ETL pipelines.',
      suggestion: null
    },
    { code: 'brand_new_rule', message: 'A rule this client has never heard of.' }
  ],
  fidelity_issues: [
    {
      kind: 'number',
      value: '300',
      location: 'experience: Backend Engineer - Contoso Bank',
      message: 'The number 300 is not in your saved CV.'
    }
  ],
  keyword_coverage: {
    offer_keywords: ['Python', 'Kubernetes', 'Go', 'Terraform'],
    present_in_cv: ['Python', 'Go'],
    missing: ['Kubernetes', 'Terraform'],
    supported_by_saved_cv: ['Terraform'],
    coverage: 0.5,
    suggestions: ['Terraform is in your skills: move it up so it gets printed.']
  }
};
