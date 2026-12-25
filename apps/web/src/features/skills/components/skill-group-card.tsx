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
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState } from 'react';

import { Icons } from '@/components/icons';
import { AlertModal } from '@/components/modal/alert-modal';
import { RowActions } from '@/components/section/row-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { deleteSkill } from '@/lib/api/generated/endpoints/profile/profile';
import type {
  ProfileSkillGroup,
  ProfileSkillItem,
  SkillCategoryRef
} from '@/lib/api/generated/models';
import { cn } from '@/lib/utils';
import { useReorderSkills } from '../hooks/use-reorder-skills';
import {
  categoryLabel,
  OTHER_LABEL,
  useDeleteSkillCategory,
  useRenameSkillCategory
} from '../hooks/use-skill-categories';
import { CategoryNameForm } from './category-name-form';
import { AddSkillButton, SkillFormDialog } from './skill-form-dialog';

function SkillChip({
  profileSkill,
  group
}: {
  profileSkill: ProfileSkillItem;
  group: ProfileSkillGroup;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging
  } = useSortable({ id: profileSkill.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        'bg-muted/40 flex items-center gap-0.5 rounded-full border py-0.5 pr-0.5 pl-1 text-sm',
        isDragging && 'bg-card relative z-10 shadow-md'
      )}
    >
      <Button
        ref={setActivatorNodeRef}
        variant='ghost'
        size='icon-xs'
        className='text-muted-foreground cursor-grab touch-none'
        aria-label={`Reorder ${profileSkill.name}`}
        {...attributes}
        {...listeners}
      >
        <Icons.gripVertical />
      </Button>
      <span className='px-1 font-medium'>{profileSkill.name}</span>
      <RowActions
        compact
        noun='skill'
        label={profileSkill.name}
        onDelete={() => deleteSkill(profileSkill.id)}
        renderEdit={(onOpenChange) => (
          <SkillFormDialog
            profileSkill={profileSkill}
            category={group.category}
            onOpenChange={onOpenChange}
          />
        )}
      />
    </li>
  );
}

function CategoryActions({
  category,
  onRename
}: {
  category: SkillCategoryRef;
  onRename: () => void;
}) {
  const remove = useDeleteSkillCategory();
  const [deleting, setDeleting] = useState(false);
  const [removing, setRemoving] = useState(false);
  return (
    <>
      <AlertModal
        isOpen={deleting}
        onClose={() => setDeleting(false)}
        loading={removing}
        onConfirm={async () => {
          setRemoving(true);
          try {
            await remove(category);
            setDeleting(false);
          } catch {
            return;
          } finally {
            setRemoving(false);
          }
        }}
        title={`Delete ${category.name}?`}
        description={`The skills in this category will move to ${OTHER_LABEL}. This cannot be undone.`}
        confirmLabel='Delete'
      />
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger render={<Button variant='ghost' size='icon-sm' />}>
          <span className='sr-only'>Open actions for {category.name}</span>
          <Icons.ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={onRename}>
              <Icons.edit className='mr-2 h-4 w-4' /> Rename
            </DropdownMenuItem>
            <DropdownMenuItem variant='destructive' onClick={() => setDeleting(true)}>
              <Icons.trash className='mr-2 h-4 w-4' /> Delete
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

export function SkillGroupCard({ group }: { group: ProfileSkillGroup }) {
  const { category } = group;
  const headingId = `skill-group-${category?.id ?? 'other'}`;
  const [renaming, setRenaming] = useState(false);
  const rename = useRenameSkillCategory();
  const reorder = useReorderSkills();
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging
  } = useSortable({ id: category?.id ?? headingId, disabled: !category });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = group.skills.findIndex((skill) => skill.id === active.id);
    const to = group.skills.findIndex((skill) => skill.id === over.id);
    if (from < 0 || to < 0) return;
    reorder.mutate({
      categoryId: category?.id ?? null,
      ids: arrayMove(group.skills, from, to).map((skill) => skill.id)
    });
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && 'relative z-10')}
    >
      <Card className={cn('gap-0 py-0', isDragging && 'shadow-lg')}>
        <CardHeader className='flex items-center gap-2 border-b py-3'>
          {category && (
            <Button
              ref={setActivatorNodeRef}
              variant='ghost'
              size='icon-sm'
              className='text-muted-foreground -ml-2 cursor-grab touch-none'
              aria-label={`Reorder ${category.name}`}
              {...attributes}
              {...listeners}
            >
              <Icons.gripVertical />
            </Button>
          )}
          {category && renaming ? (
            <div className='min-w-0 flex-1'>
              <CategoryNameForm
                initialName={category.name}
                label={`New name for ${category.name}`}
                submitLabel='Save'
                onSubmit={async (name) => {
                  await rename(category, name);
                  setRenaming(false);
                }}
                onCancel={() => setRenaming(false)}
              />
            </div>
          ) : (
            <>
              <CardTitle id={headingId} className='flex min-w-0 flex-1 items-center gap-2'>
                <span className='truncate'>{categoryLabel(category)}</span>
                <Badge variant='secondary'>{group.skills.length}</Badge>
              </CardTitle>
              <AddSkillButton variant='outline' categoryId={category?.id ?? null} />
              {category && (
                <CategoryActions category={category} onRename={() => setRenaming(true)} />
              )}
            </>
          )}
        </CardHeader>
        {group.skills.length === 0 ? (
          <p className='text-muted-foreground p-4 text-sm'>
            No skills yet, so it is not printed on your CV.
          </p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext
              items={group.skills.map((skill) => skill.id)}
              strategy={rectSortingStrategy}
            >
              <ul
                aria-label={`${categoryLabel(category)} skills`}
                data-skill-group={category?.id ?? 'other'}
                className='flex flex-wrap gap-2 p-4'
              >
                {group.skills.map((profileSkill) => (
                  <SkillChip key={profileSkill.id} profileSkill={profileSkill} group={group} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </Card>
    </li>
  );
}
