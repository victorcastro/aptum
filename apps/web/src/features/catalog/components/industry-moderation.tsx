'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { TextField } from '@/components/forms/form-fields';
import { Icons } from '@/components/icons';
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
import { useInvalidateCompanies } from '@/features/companies/hooks/use-invalidate-companies';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage } from '@/lib/api/errors';
import {
  createIndustry,
  getListIndustriesQueryKey,
  renameIndustry,
  useListIndustries
} from '@/lib/api/generated/endpoints/companies/companies';
import type { IndustryRead } from '@/lib/api/generated/models';
import { industrySchema, type IndustryInput, type IndustryValues } from '../schemas/catalog';

interface IndustryDialogProps {
  industry?: IndustryRead;
  onClose: () => void;
}

function IndustryDialog({ industry, onClose }: IndustryDialogProps) {
  const queryClient = useQueryClient();
  const invalidateCompanies = useInvalidateCompanies();
  const form = useForm<IndustryInput, unknown, IndustryValues>({
    resolver: zodResolver(industrySchema),
    defaultValues: { name: industry?.name ?? '' }
  });
  useUnsavedChanges(form.formState.isDirty);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const saved = industry
        ? await renameIndustry(industry.id, values)
        : await createIndustry(values);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListIndustriesQueryKey() }),
        invalidateCompanies()
      ]);
      toast.success(industry ? `Renamed to ${saved.name}` : `${saved.name} added`);
      onClose();
    } catch (error) {
      toast.error(
        errorMessage(
          error,
          industry ? 'Could not rename the industry' : 'Could not add the industry'
        )
      );
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{industry ? 'Rename industry' : 'New industry'}</DialogTitle>
          <DialogDescription>
            Industries are shared across Aptum and shown on every company that uses them.
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(event) => void onSubmit(event)} className='flex flex-col gap-4'>
          <TextField control={form.control} name='name' label='Name' required />
          <DialogFooter>
            <Button type='button' variant='outline' onClick={onClose}>
              Cancel
            </Button>
            <LoadingButton type='submit' loading={form.formState.isSubmitting}>
              {industry ? 'Rename' : 'Add industry'}
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function IndustryModeration() {
  const industries = useListIndustries();
  const [dialog, setDialog] = useState<{ industry?: IndustryRead } | null>(null);

  return (
    <div className='flex flex-col gap-4'>
      <div>
        <Button size='sm' onClick={() => setDialog({})}>
          <Icons.add />
          New industry
        </Button>
      </div>
      {dialog && <IndustryDialog industry={dialog.industry} onClose={() => setDialog(null)} />}
      {industries.isPending && <Skeleton aria-label='Loading' className='h-40 w-full' />}
      {industries.isError && (
        <SectionLoadError error={industries.error} onRetry={() => void industries.refetch()} />
      )}
      {industries.data?.length === 0 && (
        <SectionEmpty
          icon={Icons.company}
          title='No industries yet'
          description='Add the first one.'
        />
      )}
      {industries.data && industries.data.length > 0 && (
        <div className='rounded-lg border'>
          <Table>
            <TableHeader className='bg-muted'>
              <TableRow>
                <TableHead>Industry</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead className='w-12'>
                  <span className='sr-only'>Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {industries.data.map((industry) => (
                <TableRow key={industry.id}>
                  <TableCell className='font-medium'>{industry.name}</TableCell>
                  <TableCell className='text-muted-foreground'>{industry.slug}</TableCell>
                  <TableCell>
                    <Button
                      variant='ghost'
                      size='icon'
                      aria-label={`Rename ${industry.name}`}
                      onClick={() => setDialog({ industry })}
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
    </div>
  );
}
