'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';

import { Icons } from '@/components/icons';
import { AlertModal } from '@/components/modal/alert-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { AdminSearchInput } from '@/features/admin/components/admin-search-input';
import { usePermissions } from '@/features/auth/hooks/use-current-user';
import { CompanyEditDialog } from '@/features/companies/components/company-edit-dialog';
import { useInvalidateCompanies } from '@/features/companies/hooks/use-invalidate-companies';
import { canEditCompany } from '@/features/companies/lib/company';
import { useCountryName } from '@/features/countries/hooks/use-countries';
import { locationLabel } from '@/features/profile/lib/profile';
import { errorMessage } from '@/lib/api/errors';
import {
  deleteCompany,
  useSearchCompanies
} from '@/lib/api/generated/endpoints/companies/companies';
import type { CompanyRead } from '@/lib/api/generated/models';
import { CatalogResults } from './catalog-search';
import { CompanyMergeDialog } from './company-merge-dialog';

type Dialog = 'edit' | 'merge' | 'delete' | null;

export function CompanyActions({ company }: { company: CompanyRead }) {
  const { can } = usePermissions();
  const [dialog, setDialog] = useState<Dialog>(null);
  const invalidateCompanies = useInvalidateCompanies();
  const remove = useMutation({
    mutationFn: () => deleteCompany(company.id),
    onSuccess: async () => {
      await invalidateCompanies();
      toast.success(`${company.name} deleted`);
      setDialog(null);
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not delete the company'))
  });

  const canEdit = canEditCompany(company);
  const canMerge = can('company:merge');
  const canDelete = can('company:delete');
  if (!canEdit && !canMerge && !canDelete) return null;

  return (
    <>
      {dialog === 'edit' && (
        <CompanyEditDialog
          company={company}
          onClose={() => setDialog(null)}
          onSaved={() => setDialog(null)}
        />
      )}
      {dialog === 'merge' && (
        <CompanyMergeDialog source={company} onClose={() => setDialog(null)} />
      )}
      <AlertModal
        isOpen={dialog === 'delete'}
        onClose={() => setDialog(null)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        title={`Delete ${company.name}?`}
        description={`“${company.name}” is removed from the shared catalog. A company that experiences still use cannot be deleted; merge it instead. This cannot be undone.`}
        confirmLabel='Delete'
      />
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger render={<Button variant='ghost' size='icon' />}>
          <span className='sr-only'>Open actions for {company.name}</span>
          <Icons.ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuGroup>
            {canEdit && (
              <DropdownMenuItem onClick={() => setDialog('edit')}>
                <Icons.edit className='mr-2 h-4 w-4' /> Edit
              </DropdownMenuItem>
            )}
            {canMerge && (
              <DropdownMenuItem onClick={() => setDialog('merge')}>
                <Icons.arrowRight className='mr-2 h-4 w-4' /> Merge into…
              </DropdownMenuItem>
            )}
            {canDelete && (
              <DropdownMenuItem variant='destructive' onClick={() => setDialog('delete')}>
                <Icons.trash className='mr-2 h-4 w-4' /> Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

export function CompanyModeration() {
  const [term, setTerm] = useState('');
  const companies = useSearchCompanies(term ? { q: term } : {});
  const countryName = useCountryName();

  return (
    <div className='flex flex-col gap-4'>
      <AdminSearchInput label='Search companies' value={term} onChange={setTerm} className='w-72' />
      <CatalogResults term={term} query={companies} noun='companies' browsable>
        {(items) => (
          <div className='rounded-lg border'>
            <Table>
              <TableHeader className='bg-muted'>
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead className='w-12'>
                    <span className='sr-only'>Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((company) => (
                  <TableRow key={company.id}>
                    <TableCell>
                      <span className='flex items-center gap-2'>
                        <span className='font-medium'>{company.name}</span>
                        <span className='text-muted-foreground text-xs'>#{company.id}</span>
                        {company.is_consultancy && <Badge variant='secondary'>Consultancy</Badge>}
                      </span>
                    </TableCell>
                    <TableCell className='text-muted-foreground'>
                      {locationLabel(
                        [company.industry?.name, company.city, countryName(company.country_code)],
                        'No details'
                      )}
                    </TableCell>
                    <TableCell>
                      <CompanyActions company={company} />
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
