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
import { useCreateCompany } from '@/lib/api/generated/endpoints/companies/companies';
import type { CompanyRead } from '@/lib/api/generated/models';
import {
  companyFormSchema,
  type CompanyFormInput,
  type CompanyFormValues
} from '../schemas/company';
import { CompanyFields } from './company-fields';

interface CompanyCreateDialogProps {
  initialName: string;
  onClose: () => void;
  onCreated: (company: CompanyRead) => void;
}

export function CompanyCreateDialog({ initialName, onClose, onCreated }: CompanyCreateDialogProps) {
  const createCompany = useCreateCompany();

  const form = useForm<CompanyFormInput, unknown, CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues: {
      name: initialName,
      industry_id: null,
      city: null,
      country_code: null,
      website: null,
      is_consultancy: false
    }
  });
  useUnsavedChanges(form.formState.isDirty);

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const company = await createCompany.mutateAsync({ data: values });
      toast.success(`${company.name} is ready to use`);
      onCreated(company);
    } catch (error) {
      toast.error(errorMessage(error, 'Could not create the company'));
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New company</DialogTitle>
          <DialogDescription>
            Companies are shared across Aptum. If one with this name already exists, it is reused.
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
              Create company
            </LoadingButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
