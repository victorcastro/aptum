'use client';

import { useState } from 'react';
import { toast } from 'sonner';

import { AlertModal } from '@/components/modal/alert-modal';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { CompanyCombobox } from '@/features/companies/components/company-combobox';
import { useInvalidateCompanies } from '@/features/companies/hooks/use-invalidate-companies';
import type { CompanyOption } from '@/features/companies/lib/company';
import { errorMessage } from '@/lib/api/errors';
import { useMergeCompany } from '@/lib/api/generated/endpoints/companies/companies';
import type { CompanyRead } from '@/lib/api/generated/models';

interface CompanyMergeDialogProps {
  source: CompanyRead;
  onClose: () => void;
}

export function CompanyMergeDialog({ source, onClose }: CompanyMergeDialogProps) {
  const [target, setTarget] = useState<CompanyOption | null>(null);
  const [confirming, setConfirming] = useState(false);
  const merge = useMergeCompany();
  const invalidateCompanies = useInvalidateCompanies();
  const targetId = `merge-target-${source.id}`;

  const confirm = async () => {
    if (!target) return;
    try {
      const kept = await merge.mutateAsync({
        companyId: source.id,
        data: { target_id: target.id }
      });
      await invalidateCompanies();
      toast.success(`${source.name} was merged into ${kept.name}`);
      onClose();
    } catch (error) {
      setConfirming(false);
      toast.error(errorMessage(error, 'Could not merge the companies'));
    }
  };

  return (
    <>
      <Dialog open={!confirming} onOpenChange={(open) => !open && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Merge {source.name}</DialogTitle>
            <DialogDescription>
              Every experience that uses {source.name} moves to the company you pick, and{' '}
              {source.name} is deleted.
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor={targetId}>Merge into</FieldLabel>
            <CompanyCombobox
              id={targetId}
              value={target}
              onChange={setTarget}
              creatable={false}
              editable={false}
              excludeIds={[source.id]}
              placeholder='Search the company to keep…'
            />
            <FieldDescription>The company you pick keeps its name and details.</FieldDescription>
          </Field>
          <DialogFooter>
            <Button type='button' variant='outline' onClick={onClose}>
              Cancel
            </Button>
            <Button
              type='button'
              variant='destructive'
              disabled={!target}
              onClick={() => setConfirming(true)}
            >
              Merge…
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertModal
        isOpen={confirming && target !== null}
        onClose={() => setConfirming(false)}
        onConfirm={() => void confirm()}
        loading={merge.isPending}
        title={`Merge ${source.name} into ${target?.name ?? ''}?`}
        description={`Every experience moves from “${source.name}” to “${target?.name ?? ''}”, and “${source.name}” is deleted. This cannot be undone.`}
        confirmLabel='Merge companies'
      />
    </>
  );
}
