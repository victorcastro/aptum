'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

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
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage } from '@/lib/api/errors';
import { useUpdateCompany } from '@/lib/api/generated/endpoints/companies/companies';
import type { CompanyRead } from '@/lib/api/generated/models';
import { useInvalidateCompanies } from '../hooks/use-invalidate-companies';
import { toCompanyFormValues, type CompanyOption } from '../lib/company';
import {
  companyFormSchema,
  type CompanyFormInput,
  type CompanyFormValues
} from '../schemas/company';
import { CompanyFields } from './company-fields';

interface CompanyEditDialogProps {
  company: CompanyOption;
  onClose: () => void;
  onSaved: (company: CompanyRead) => void;
}

export function CompanyEditDialog({ company, onClose, onSaved }: CompanyEditDialogProps) {
  const updateCompany = useUpdateCompany();
  const invalidateCompanies = useInvalidateCompanies();

  const form = useForm<CompanyFormInput, unknown, CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues: toCompanyFormValues(company)
  });
  useUnsavedChanges(form.formState.isDirty);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const saved = await updateCompany.mutateAsync({ companyId: company.id, data: values });
      await invalidateCompanies();
      toast.success(`${saved.name} updated`);
      onSaved(saved);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not update the company'));
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit company</DialogTitle>
          <DialogDescription>
            Companies are shared across Aptum. Changes show on every CV that uses this company.
          </DialogDescription>
        </DialogHeader>
        <form
          noValidate
          onSubmit={(event) => {
            event.stopPropagation();
            void onSubmit(event);
          }}
          className='flex flex-col gap-4'
        >
          <CompanyFields control={form.control} />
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
