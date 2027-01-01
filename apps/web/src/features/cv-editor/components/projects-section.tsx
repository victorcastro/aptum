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
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import { Icons } from '@/components/icons';
import { RowActions } from '@/components/section/row-actions';
import { Button } from '@/components/ui/button';
import { ReviewedEntry, ReviewMark } from '@/features/cv-review/components/reviewed-part';
import { ProjectFormSheet } from '@/features/projects/components/project-form-sheet';
import { useReorderProjects } from '@/features/projects/hooks/use-reorder-projects';
import { deleteProject } from '@/lib/api/generated/endpoints/cvs/cvs';
import type { ProjectRead } from '@/lib/api/generated/models';
import { formatMonthRange } from '@/lib/month';
import { cn } from '@/lib/utils';
import { visibleRows } from '../lib/cv-entries';
import { ExternalAnchor, Meta } from './entry-parts';
import { EntryList, ExpandableText, SectionCard } from './section-card';

function ProjectEntry({ project, sortable }: { project: ProjectRead; sortable: boolean }) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging
  } = useSortable({ id: project.id, disabled: !sortable });
  return (
    <ReviewedEntry
      section='projects'
      entryId={project.id}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn('flex flex-col gap-1', isDragging && 'bg-card relative z-10 shadow-md')}
    >
      <div className='flex items-center gap-2'>
        {sortable && (
          <Button
            ref={setActivatorNodeRef}
            variant='ghost'
            size='icon-sm'
            className='text-muted-foreground -ml-2 cursor-grab touch-none'
            aria-label={`Reorder ${project.name}`}
            {...attributes}
            {...listeners}
          >
            <Icons.gripVertical />
          </Button>
        )}
        <h3 className='min-w-0 text-base font-semibold'>{project.name}</h3>
        <ReviewMark section='projects' entryId={project.id} name={project.name} />
        <div className='ml-auto'>
          <RowActions
            noun='project'
            label={project.name}
            onDelete={() => deleteProject(project.id)}
            renderEdit={(onOpenChange) => (
              <ProjectFormSheet project={project} onOpenChange={onOpenChange} />
            )}
          />
        </div>
      </div>
      <Meta
        parts={[
          (project.start_date || project.end_date) &&
            formatMonthRange(project.start_date, project.end_date)
        ]}
      />
      {project.description && <ExpandableText text={project.description} className='mt-1' />}
      {project.url && <ExternalAnchor href={project.url}>Show project</ExternalAnchor>}
    </ReviewedEntry>
  );
}

function ProjectEntries({ projects }: { projects: ProjectRead[] }) {
  const reorder = useReorderProjects();
  const visible = visibleRows(projects);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = projects.findIndex((project) => project.id === active.id);
    const to = projects.findIndex((project) => project.id === over.id);
    if (from < 0 || to < 0) return;
    reorder.mutate(arrayMove(projects, from, to));
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis]}
      onDragEnd={onDragEnd}
    >
      <SortableContext
        items={visible.map((project) => project.id)}
        strategy={verticalListSortingStrategy}
      >
        <EntryList>
          {visible.map((project) => (
            <ProjectEntry key={project.id} project={project} sortable={visible.length > 1} />
          ))}
        </EntryList>
      </SortableContext>
    </DndContext>
  );
}

export function ProjectsSection({
  projects,
  onAdd
}: {
  projects: ProjectRead[];
  onAdd: () => void;
}) {
  return (
    <SectionCard
      section='projects'
      title='Projects'
      icon={Icons.workspace}
      isEmpty={visibleRows(projects).length === 0}
      emptyText='Show projects you built or contributed to.'
      onAdd={onAdd}
      addLabel='Add project'
    >
      <ProjectEntries projects={projects} />
    </SectionCard>
  );
}
