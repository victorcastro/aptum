'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { FieldGroup } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { AdminSearchInput } from '@/features/admin/components/admin-search-input';
import { useInvalidateCurrentCv } from '@/features/cvs/hooks/use-current-cv';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage } from '@/lib/api/errors';
import {
  getSearchSkillsQueryKey,
  updateCatalogSkill,
  useSearchSkills
} from '@/lib/api/generated/endpoints/skills/skills';
import type { SkillRead } from '@/lib/api/generated/models';
import { skillEditSchema, type SkillEditInput, type SkillEditValues } from '../schemas/catalog';
import { CatalogResults } from './catalog-search';

function SkillEditDialog({ skill, onClose }: { skill: SkillRead; onClose: () => void }) {
  const queryClient = useQueryClient();
  const invalidateCurrentCv = useInvalidateCurrentCv();
  const form = useForm<SkillEditInput, unknown, SkillEditValues>({
    resolver: zodResolver(skillEditSchema),
    defaultValues: { name: skill.name }
  });
  useUnsavedChanges(form.formState.isDirty);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const saved = await updateCatalogSkill(skill.id, { name: values.name });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getSearchSkillsQueryKey() }),
        invalidateCurrentCv()
      ]);
      toast.success(`${saved.name} updated`);
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, 'Could not update the skill'));
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit skill</DialogTitle>
          <DialogDescription>
            Skills are shared across Aptum, so the new name shows on every CV that has this skill.
            Each CV keeps its own category for it.
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(event) => void onSubmit(event)} className='flex flex-col gap-4'>
          <FieldGroup>
            <TextField control={form.control} name='name' label='Name' required />
          </FieldGroup>
          <DialogFooter>
            <Button type='button' variant='outline' onClick={onClose}>
              Cancel
            </Button>
            <LoadingButton type='submit' loading={form.formState.isSubmitting}>
              Save changes
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SkillModeration() {
  const [term, setTerm] = useState('');
  const [editing, setEditing] = useState<SkillRead | null>(null);
  const skills = useSearchSkills(term ? { q: term } : {});

  return (
    <div className='flex flex-col gap-4'>
      <AdminSearchInput label='Search skills' value={term} onChange={setTerm} className='w-72' />
      {editing && <SkillEditDialog skill={editing} onClose={() => setEditing(null)} />}
      <CatalogResults term={term} query={skills} noun='skills' browsable>
        {(items) => (
          <div className='rounded-lg border'>
            <Table>
              <TableHeader className='bg-muted'>
                <TableRow>
                  <TableHead>Skill</TableHead>
                  <TableHead className='w-12'>
                    <span className='sr-only'>Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((skill) => (
                  <TableRow key={skill.id}>
                    <TableCell className='font-medium'>{skill.name}</TableCell>
                    <TableCell>
                      <Button
                        variant='ghost'
                        size='icon'
                        aria-label={`Edit ${skill.name}`}
                        onClick={() => setEditing(skill)}
                      >
                        <Icons.edit />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CatalogResults>
    </div>
  );
}
