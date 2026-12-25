import type {
  CompanySummary,
  ExperienceRead,
  ProfileRead,
  ProfileSkillGroup,
  SkillRead
} from '@/lib/api/generated/models';
import { toMonthValue } from '@/lib/month';

export interface DiagnosticMock {
  profile: ProfileRead;
  skillGroups: ProfileSkillGroup[];
}

const company = (id: number, name: string): CompanySummary => ({
  id,
  name,
  industry: null,
  city: null,
  country_code: null,
  website: null,
  logo_url: null,
  is_consultancy: false
});

const skill = (id: number, name: string): SkillRead => ({
  id,
  name,
  slug: name.toLowerCase().replaceAll(' ', '-')
});

const SKILLS = {
  typescript: skill(1, 'TypeScript'),
  nest: skill(2, 'NestJS'),
  python: skill(3, 'Python'),
  docker: skill(4, 'Docker'),
  cobol: skill(5, 'COBOL'),
  rust: skill(6, 'Rust'),
  postgres: skill(7, 'PostgreSQL')
};

export function buildDiagnosticMock(now: Date): DiagnosticMock {
  const base = now.getFullYear() * 12 + now.getMonth();
  const ago = (months: number): string => {
    const index = base - months;
    return toMonthValue(Math.floor(index / 12), (index % 12) + 1);
  };

  const experience = (
    id: number,
    position: string,
    employer: string,
    overrides: Partial<ExperienceRead>
  ): ExperienceRead => ({
    id,
    position,
    employer: company(id, employer),
    client: null,
    employment_type: 'full_time',
    work_mode: 'remote',
    location_city: 'Toronto',
    location_country_code: 'CA',
    start_date: ago(12),
    end_date: null,
    is_current: false,
    is_active: true,
    description: 'Owned the service end to end, from design to on-call.',
    functions: [
      {
        id: id * 10,
        description: 'Cut p95 latency by 40% after a query rewrite.'
      }
    ],
    skills: [SKILLS.typescript, SKILLS.nest],
    ...overrides
  });

  const experiences: ExperienceRead[] = [
    experience(1, 'Staff Engineer', 'Acme', {
      start_date: ago(30),
      is_current: true
    }),
    experience(2, 'Senior Developer', 'Globex', {
      start_date: ago(60),
      end_date: ago(26),
      skills: [SKILLS.python, SKILLS.postgres]
    }),
    experience(3, 'Developer', 'Initech', {
      start_date: ago(110),
      end_date: ago(80),
      skills: [SKILLS.rust]
    }),
    experience(4, 'Junior Developer', 'Hooli', {
      start_date: ago(140),
      end_date: ago(112),
      skills: [],
      description: null,
      functions: [],
      employment_type: null,
      work_mode: null,
      location_city: null,
      location_country_code: null
    }),
    {
      ...experience(5, 'Consultant', 'Pied Piper', {
        start_date: ago(20),
        end_date: ago(30)
      }),
      client: company(55, 'Stark Industries')
    },
    experience(6, 'Freelance Developer', 'Self', {
      start_date: ago(8),
      end_date: ago(2),
      is_current: true,
      employment_type: 'freelance'
    }),
    experience(7, 'Contractor', 'Wayne Enterprises', {
      start_date: ago(160),
      end_date: null,
      is_current: false,
      employment_type: 'contract'
    }),
    experience(8, 'Tech Lead', 'Umbrella', {
      start_date: ago(-3),
      end_date: ago(-9),
      description: 'Starts next quarter.'
    }),
    experience(9, 'Analyst', 'Soylent', {
      start_date: '2012-13',
      end_date: ago(170)
    }),
    experience(10, 'Hidden role', 'Hidden Co', {
      is_active: false,
      skills: []
    })
  ];

  const profile: ProfileRead = {
    id: '00000000-0000-4000-8000-000000000001',
    user_id: 1,
    name: 'Main',
    is_default: true,
    first_name: 'Jane',
    last_name: 'Example',
    headline: null,
    summary: 'Backend engineer.',
    phone: null,
    contact_email: 'jane@example.com',
    based_in: 'CA',
    links: [
      {
        kind: 'github',
        label: 'GitHub',
        url: 'https://github.com/jane-example',
        visible: false
      }
    ],
    experiences,
    educations: [
      {
        id: 1,
        institution: 'University of Toronto',
        degree_id: 1,
        degree: { id: 1, name: 'BSc' },
        field_of_study: 'Computer Science',
        start_year: 2008,
        end_year: 2012
      },
      {
        id: 2,
        institution: 'Open Academy',
        degree_id: 2,
        degree: { id: 2, name: 'Diploma' },
        field_of_study: null
      },
      {
        id: 3,
        institution: 'Tech Institute',
        degree_id: 3,
        degree: { id: 3, name: 'MSc' },
        field_of_study: 'AI',
        start_year: 2026,
        end_year: 2024
      },
      {
        id: 4,
        institution: 'Online School',
        degree_id: 4,
        degree: { id: 4, name: 'Certificate' },
        field_of_study: 'Data',
        start_year: 2022,
        end_year: 2019
      },
      {
        id: 5,
        institution: 'Night University',
        degree_id: 5,
        degree: { id: 5, name: 'MBA' },
        field_of_study: 'Business',
        start_year: 2025,
        end_year: 2028
      },
      {
        id: 6,
        institution: '',
        degree_id: 0,
        degree: { id: 0, name: '' },
        start_year: 2010,
        end_year: 2012
      }
    ],
    languages: [
      {
        id: 1,
        language_code: 'en',
        language_name: 'English',
        proficiency: 'C1',
        is_active: true
      },
      {
        id: 2,
        language_code: 'es',
        language_name: 'Spanish',
        proficiency: '',
        is_active: true
      },
      {
        id: 3,
        language_code: 'fr',
        language_name: 'French',
        proficiency: 'X9',
        is_active: true
      },
      {
        id: 4,
        language_code: 'en',
        language_name: 'English',
        proficiency: 'B2',
        is_active: true
      },
      {
        id: 5,
        language_code: 'de',
        language_name: '',
        proficiency: 'A2',
        is_active: true
      }
    ],
    certifications: [
      {
        id: 1,
        name: 'AWS Solutions Architect',
        issuing_organization: 'Amazon',
        issue_date: ago(40),
        expiration_date: ago(4),
        credential_id: 'AWS-123',
        credential_url: 'https://example.com/aws',
        show_credential_url: true,
        is_active: true
      },
      {
        id: 2,
        name: 'Kubernetes Administrator',
        issuing_organization: 'CNCF',
        issue_date: ago(34),
        expiration_date: ago(-2),
        credential_id: 'CKA-9',
        credential_url: null,
        show_credential_url: true,
        is_active: true
      },
      {
        id: 3,
        name: 'Scrum Master',
        issuing_organization: 'Scrum.org',
        issue_date: ago(10),
        expiration_date: ago(15),
        credential_id: null,
        credential_url: null,
        show_credential_url: true,
        is_active: true
      },
      {
        id: 4,
        name: 'Terraform Associate',
        issuing_organization: 'HashiCorp',
        issue_date: null,
        expiration_date: null,
        credential_id: null,
        credential_url: 'https://example.com/tf',
        show_credential_url: false,
        is_active: true
      },
      {
        id: 5,
        name: 'Security+',
        issuing_organization: 'CompTIA',
        issue_date: ago(-2),
        expiration_date: null,
        credential_id: 'SEC-1',
        credential_url: null,
        show_credential_url: true,
        is_active: true
      }
    ],
    projects: [
      {
        id: 1,
        name: 'Open source CLI',
        description: 'A command line tool with 2k stars.',
        url: 'https://github.com/jane-example/cli',
        start_date: ago(30),
        end_date: null,
        show_url: true,
        is_active: true
      },
      {
        id: 2,
        name: 'Side project',
        description: null,
        url: null,
        start_date: ago(8),
        end_date: ago(14),
        show_url: true,
        is_active: true
      },
      {
        id: 3,
        name: 'Hackathon entry',
        description: 'Won second place.',
        url: 'https://example.com/hack',
        start_date: null,
        end_date: ago(12),
        show_url: false,
        is_active: true
      }
    ]
  };

  const skillGroups: ProfileSkillGroup[] = [
    {
      category: { id: 2, name: 'Backend' },
      skills: [
        {
          id: 1,
          skill_id: 1,
          name: 'TypeScript'
        },
        {
          id: 2,
          skill_id: 2,
          name: 'NestJS'
        },
        {
          id: 3,
          skill_id: 3,
          name: 'Python'
        },
        {
          id: 4,
          skill_id: 3,
          name: 'Python'
        },
        {
          id: 5,
          skill_id: 4,
          name: 'Docker'
        },
        {
          id: 6,
          skill_id: 5,
          name: 'COBOL'
        }
      ]
    }
  ];

  return { profile, skillGroups };
}
