'use client';

import { Icons } from '@/components/icons';
import { SectionLoadError } from '@/components/section/section-table';
import { Skeleton } from '@/components/ui/skeleton';
import { categoryLabel } from '@/features/skills/hooks/use-skill-categories';
import { useListSkillsGrouped } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { CVSkillGroup } from '@/lib/api/generated/models';
import { SectionCard } from './section-card';

function SkillEntries({ groups }: { groups: CVSkillGroup[] }) {
  return (
    <div className='flex flex-col gap-5'>
      {groups.map((group) => (
        <div key={group.category?.id ?? 'other'} className='flex flex-col gap-2'>
          <h3 className='text-muted-foreground text-xs font-semibold tracking-wide uppercase'>
            {categoryLabel(group.category)}
          </h3>
          <ul className='flex flex-wrap items-baseline gap-x-1 text-sm'>
            {group.skills.map((skill, index) => (
              <li key={skill.id} className='flex items-center'>
                <span className='font-medium'>{skill.name}</span>
                {index < group.skills.length - 1 && <span aria-hidden>,</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function SkillsSection({ onEdit }: { onEdit: () => void }) {
  const skills = useListSkillsGrouped();
  const groups = skills.data?.groups ?? [];
  return (
    <SectionCard
      section='skills'
      title='Skills'
      icon={Icons.skills}
      onEdit={onEdit}
      isEmpty={!skills.isPending && !skills.error && groups.length === 0}
      emptyText='List the skills you want recruiters to see.'
    >
      {skills.isPending ? (
        <Skeleton className='h-24 w-full' role='status' aria-label='Loading skills' />
      ) : skills.error ? (
        <SectionLoadError error={skills.error} onRetry={() => void skills.refetch()} />
      ) : (
        <SkillEntries groups={groups} />
      )}
    </SectionCard>
  );
}
