'use client';

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable';

import { Icons } from '@/components/icons';
import { SectionEmpty, SectionLoadError } from '@/components/section/section-table';
import { Skeleton } from '@/components/ui/skeleton';
import { useListSkillsGrouped } from '@/lib/api/generated/endpoints/profile/profile';
import type { ProfileSkillGroup } from '@/lib/api/generated/models';
import { useReorderSkillCategories, useSkillCategories } from '../hooks/use-skill-categories';
import { withEmptyCategories } from '../lib/skill-groups';
import { AddCategoryButton } from './add-category-button';
import { AddSkillButton } from './skill-form-dialog';
import { SkillGroupCard } from './skill-group-card';

export function SkillGroups() {
  const skills = useListSkillsGrouped();
  const categories = useSkillCategories();

  if (skills.isPending) {
    return (
      <div className='flex flex-col gap-4' role='status' aria-label='Loading'>
        <Skeleton className='h-32 rounded-xl' />
        <Skeleton className='h-32 rounded-xl' />
      </div>
    );
  }
  if (skills.error || !skills.data) {
    return <SectionLoadError error={skills.error} onRetry={() => void skills.refetch()} />;
  }
  const groups = withEmptyCategories(skills.data.groups, categories.data ?? []);

  return (
    <div className='flex flex-col gap-4'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <p className='text-muted-foreground text-sm'>
          Drag a category or a skill to change its order on your CV.
        </p>
        <AddCategoryButton />
      </div>
      {skills.data.groups.length === 0 && (
        <SectionEmpty
          icon={Icons.skills}
          title='No skills yet'
          description='Add the skills you want on your CV.'
          action={<AddSkillButton />}
        />
      )}
      {groups.length > 0 && <SkillGroupList groups={groups} />}
    </div>
  );
}

function SkillGroupList({ groups }: { groups: ProfileSkillGroup[] }) {
  const { data: categories = [] } = useSkillCategories();
  const reorder = useReorderSkillCategories();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = categories.findIndex((category) => category.id === active.id);
    const to = categories.findIndex((category) => category.id === over.id);
    if (from < 0 || to < 0) return;
    reorder.mutate(arrayMove(categories, from, to));
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis]}
      onDragEnd={onDragEnd}
    >
      <SortableContext
        items={groups.flatMap((group) => group.category?.id ?? [])}
        strategy={verticalListSortingStrategy}
      >
        <ol aria-label='Categories' className='flex flex-col gap-4'>
          {groups.map((group) => (
            <SkillGroupCard key={group.category?.id ?? 'other'} group={group} />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
