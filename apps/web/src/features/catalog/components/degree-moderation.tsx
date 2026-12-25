'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { SelectField, TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import { AlertModal } from '@/components/modal/alert-modal';
import { SectionEmpty, SectionLoadError } from '@/components/section/section-table';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { LoadingButton } from '@/components/ui/loading-button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { useDegrees } from '@/features/educations/hooks/use-degrees';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage } from '@/lib/api/errors';
import { ApiError } from '@/lib/api/fetcher';
import {
  createDegree,
  deleteDegree,
  getListDegreesQueryKey,
  updateDegree
} from '@/lib/api/generated/endpoints/commons/commons';
import type { DegreeGroupRead, DegreeRead } from '@/lib/api/generated/models';
import { degreeSchema, NEW_LEVEL, type DegreeInput, type DegreeValues } from '../schemas/catalog';

const DUPLICATE_NAME = 'A degree with this name already exists';
const IN_USE = 'In use, cannot be deleted';

interface EditingDegree {
  degree: DegreeRead;
  level: string;
}

interface DegreeDialogProps {
  editing?: EditingDegree;
  levels: string[];
  onClose: () => void;
}

function useRefreshDegrees() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: getListDegreesQueryKey() });
}

function DegreeDialog({ editing, levels, onClose }: DegreeDialogProps) {
  const refreshDegrees = useRefreshDegrees();
  const form = useForm<DegreeInput, unknown, DegreeValues>({
    resolver: zodResolver(degreeSchema),
    defaultValues: {
      name: editing?.degree.name ?? '',
      level: editing?.level ?? (levels.length === 0 ? NEW_LEVEL : ''),
      newLevel: ''
    }
  });
  useUnsavedChanges(form.formState.isDirty);
  const level = useWatch({ control: form.control, name: 'level' });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (editing) {
        const changes = {
          ...(values.name !== editing.degree.name && { name: values.name }),
          ...(values.level !== editing.level && { level: values.level })
        };
        if (Object.keys(changes).length === 0) {
          onClose();
          return;
        }
        const saved = await updateDegree(editing.degree.id, changes);
        await refreshDegrees();
        toast.success(`${saved.name} updated`);
      } else {
        const saved = await createDegree({ name: values.name, level: values.level });
        await refreshDegrees();
        toast.success(`${saved.name} added`);
      }
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        form.setError('name', { message: DUPLICATE_NAME });
        return;
      }
      if (error instanceof ApiError && error.status === 400) {
        const field = /level/i.test(error.message) && level === NEW_LEVEL ? 'newLevel' : 'name';
        form.setError(field, { message: error.message });
        return;
      }
      if (error instanceof ApiError && error.status === 404) {
        await refreshDegrees();
        toast.error('This degree no longer exists. The list was refreshed.');
        onClose();
        return;
      }
      toast.error(
        errorMessage(error, editing ? 'Could not update the degree' : 'Could not add the degree')
      );
    }
  });

  const levelOptions = [
    ...levels.map((name) => ({ value: name, label: name })),
    { value: NEW_LEVEL, label: 'New level…' }
  ];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit degree' : 'New degree'}</DialogTitle>
          <DialogDescription>
            Degrees are shared across Aptum. A new or moved degree goes to the end of its level.
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(event) => void onSubmit(event)} className='flex flex-col gap-4'>
          <TextField control={form.control} name='name' label='Name' required />
          <SelectField
            control={form.control}
            name='level'
            label='Level'
            required
            options={levelOptions}
            placeholder='Select a level'
          />
          {level === NEW_LEVEL && (
            <TextField
              control={form.control}
              name='newLevel'
              label='New level name'
              required
              description='A level that already exists, in any case, reuses its spelling.'
            />
          )}
          <DialogFooter>
            <Button type='button' variant='outline' onClick={onClose}>
              Cancel
            </Button>
            <LoadingButton type='submit' loading={form.formState.isSubmitting}>
              {editing ? 'Save' : 'Add degree'}
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDegreeModal({ degree, onClose }: { degree: DegreeRead; onClose: () => void }) {
  const refreshDegrees = useRefreshDegrees();
  const [loading, setLoading] = useState(false);

  const confirm = async () => {
    setLoading(true);
    try {
      await deleteDegree(degree.id);
      await refreshDegrees();
      toast.success(`${degree.name} deleted`);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        toast.error(IN_USE);
      } else if (error instanceof ApiError && error.status === 404) {
        await refreshDegrees();
        toast.error('This degree no longer exists. The list was refreshed.');
      } else {
        toast.error(errorMessage(error, 'Could not delete the degree'));
      }
    } finally {
      setLoading(false);
      onClose();
    }
  };

  return (
    <AlertModal
      isOpen
      onClose={onClose}
      onConfirm={() => void confirm()}
      loading={loading}
      title={`Delete ${degree.name}?`}
      description='A degree that an education still uses cannot be deleted. This cannot be undone.'
      confirmLabel='Delete'
    />
  );
}

interface DegreeGroupTableProps {
  group: DegreeGroupRead;
  onEdit: (editing: EditingDegree) => void;
  onDelete: (degree: DegreeRead) => void;
}

function DegreeGroupTable({ group, onEdit, onDelete }: DegreeGroupTableProps) {
  return (
    <div className='rounded-lg border'>
      <Table>
        <TableHeader className='bg-muted'>
          <TableRow>
            <TableHead>{group.heading}</TableHead>
            <TableHead className='w-24'>
              <span className='sr-only'>Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {group.options.map((degree) => (
            <TableRow key={degree.id}>
              <TableCell className='font-medium'>{degree.name}</TableCell>
              <TableCell>
                <div className='flex justify-end'>
                  <Button
                    variant='ghost'
                    size='icon'
                    aria-label={`Edit ${degree.name}`}
                    onClick={() => onEdit({ degree, level: group.heading })}
                  >
                    <Icons.edit />
                  </Button>
                  <Button
                    variant='ghost'
                    size='icon'
                    aria-label={`Delete ${degree.name}`}
                    onClick={() => onDelete(degree)}
                  >
                    <Icons.trash />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function DegreeModeration() {
  const degrees = useDegrees();
  const [dialog, setDialog] = useState<{ editing?: EditingDegree } | null>(null);
  const [deleting, setDeleting] = useState<DegreeRead | null>(null);
  const groups = degrees.data ?? [];

  return (
    <div className='flex flex-col gap-4'>
      <div>
        <Button size='sm' onClick={() => setDialog({})}>
          <Icons.add />
          New degree
        </Button>
      </div>
      {dialog && (
        <DegreeDialog
          editing={dialog.editing}
          levels={groups.map((group) => group.heading)}
          onClose={() => setDialog(null)}
        />
      )}
      {deleting && <DeleteDegreeModal degree={deleting} onClose={() => setDeleting(null)} />}
      {degrees.isPending && <Skeleton aria-label='Loading' className='h-40 w-full' />}
      {degrees.isError && (
        <SectionLoadError error={degrees.error} onRetry={() => void degrees.refetch()} />
      )}
      {degrees.data?.length === 0 && (
        <SectionEmpty
          icon={Icons.education}
          title='No degrees yet'
          description='Add the first one.'
        />
      )}
      {groups.map((group) => (
        <DegreeGroupTable
          key={group.heading}
          group={group}
          onEdit={(editing) => setDialog({ editing })}
          onDelete={setDeleting}
        />
      ))}
    </div>
  );
}
