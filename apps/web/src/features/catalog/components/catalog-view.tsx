'use client';

import { parseAsString, useQueryState } from 'nuqs';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePermissions } from '@/features/auth/hooks/use-current-user';
import type { Permission } from '@/features/auth/lib/permissions';
import {
  COMPANY_MODERATION,
  DEGREE_MODERATION,
  INDUSTRY_MODERATION,
  SKILL_MODERATION
} from '../lib/catalog-permissions';
import { CompanyModeration } from './company-moderation';
import { DegreeModeration } from './degree-moderation';
import { IndustryModeration } from './industry-moderation';
import { SkillModeration } from './skill-moderation';

const TABS: Array<{
  value: string;
  label: string;
  permissions: readonly Permission[];
  content: () => React.ReactNode;
}> = [
  {
    value: 'companies',
    label: 'Companies',
    permissions: COMPANY_MODERATION,
    content: () => <CompanyModeration />
  },
  {
    value: 'skills',
    label: 'Skills',
    permissions: SKILL_MODERATION,
    content: () => <SkillModeration />
  },
  {
    value: 'industries',
    label: 'Industries',
    permissions: INDUSTRY_MODERATION,
    content: () => <IndustryModeration />
  },
  {
    value: 'degrees',
    label: 'Degrees',
    permissions: DEGREE_MODERATION,
    content: () => <DegreeModeration />
  }
];

export function CatalogView() {
  const { canAny } = usePermissions();
  const tabs = TABS.filter((tab) => canAny(tab.permissions));
  const [selected, setSelected] = useQueryState('tab', parseAsString);
  const active = tabs.find((tab) => tab.value === selected) ?? tabs[0];
  if (!active) return null;

  return (
    <Tabs value={active.value} onValueChange={(value) => void setSelected(String(value))}>
      <TabsList>
        {tabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className='pt-4'>
          {tab.content()}
        </TabsContent>
      ))}
    </Tabs>
  );
}
