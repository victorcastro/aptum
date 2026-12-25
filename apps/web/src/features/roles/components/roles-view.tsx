'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';

import { Icons } from '@/components/icons';
import { AlertModal } from '@/components/modal/alert-modal';
import { SectionEmpty, SectionLoadError } from '@/components/section/section-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import { usePermissions, useRefreshCurrentUser } from '@/features/auth/hooks/use-current-user';
import { errorMessage } from '@/lib/api/errors';
import {
  createRole,
  deleteRole,
  getListRolesQueryKey,
  updateRole,
  useListRoles
} from '@/lib/api/generated/endpoints/admin/admin';
import type { Permission, RoleRead } from '@/lib/api/generated/models';
import { roleDeleteBlock, roleEditBlock } from '../lib/role-policy';
import { RoleDialog } from './role-dialog';

function useAfterRoleChange() {
  const queryClient = useQueryClient();
  const refreshCurrentUser = useRefreshCurrentUser();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: getListRolesQueryKey() }),
      refreshCurrentUser()
    ]);
}

export function RolesView() {
  const roles = useListRoles();
  const { user: me, can } = usePermissions();
  const afterChange = useAfterRoleChange();
  const [dialog, setDialog] = useState<{ role?: RoleRead } | null>(null);
  const [deleting, setDeleting] = useState<RoleRead | null>(null);

  const remove = useMutation({
    mutationFn: (role: RoleRead) => deleteRole(role.id),
    onSuccess: (_, role) => {
      toast.success(`${role.name} deleted`);
      setDeleting(null);
    },
    onError: (error) => toast.error(errorMessage(error, 'Could not delete the role')),
    onSettled: () => afterChange()
  });

  const save = async (request: Promise<RoleRead>) => {
    const saved = await request;
    await afterChange();
    return saved;
  };

  return (
    <div className='flex flex-col gap-4'>
      {can('role:manage') && (
        <div>
          <Button size='sm' onClick={() => setDialog({})}>
            <Icons.add />
            New role
          </Button>
        </div>
      )}
      {dialog && (
        <RoleDialog
          role={dialog.role}
          onClose={() => setDialog(null)}
          onSave={(values, changes) =>
            save(
              dialog.role
                ? updateRole(dialog.role.id, changes)
                : createRole({ ...values, permissions: values.permissions as Permission[] })
            )
          }
        />
      )}
      <AlertModal
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting)}
        loading={remove.isPending}
        title={`Delete the ${deleting?.name ?? ''} role?`}
        description='The role and its permissions will be removed. This cannot be undone.'
        confirmLabel='Delete'
      />
      {roles.isPending && <Skeleton aria-label='Loading' className='h-40 w-full' />}
      {roles.isError && (
        <SectionLoadError error={roles.error} onRetry={() => void roles.refetch()} />
      )}
      {roles.data?.length === 0 && (
        <SectionEmpty icon={Icons.lock} title='No roles yet' description='Create the first one.' />
      )}
      {roles.data && roles.data.length > 0 && (
        <div className='rounded-lg border'>
          <Table>
            <TableHeader className='bg-muted'>
              <TableRow>
                <TableHead>Role</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className='text-right'>Permissions</TableHead>
                <TableHead className='text-right'>Users</TableHead>
                <TableHead className='w-24'>
                  <span className='sr-only'>Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.data.map((role) => {
                const editable = roleEditBlock(me, role) === null;
                const deleteBlock = roleDeleteBlock(me, role);
                return (
                  <TableRow key={role.id}>
                    <TableCell className='font-medium'>
                      <span className='flex items-center gap-2'>
                        {role.name}
                        {role.is_system && <Badge variant='secondary'>System</Badge>}
                      </span>
                    </TableCell>
                    <TableCell className='text-muted-foreground max-w-80 truncate'>
                      {role.description || '—'}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>
                      {role.permissions.length}
                    </TableCell>
                    <TableCell className='text-right tabular-nums'>{role.users_count}</TableCell>
                    <TableCell>
                      <div className='flex justify-end gap-1'>
                        <Button
                          variant='ghost'
                          size='icon'
                          aria-label={`${editable ? 'Edit' : 'View'} ${role.name}`}
                          onClick={() => setDialog({ role })}
                        >
                          {editable ? <Icons.edit /> : <Icons.info />}
                        </Button>
                        {can('role:manage') && (
                          <span title={deleteBlock ?? undefined}>
                            <Button
                              variant='ghost'
                              size='icon'
                              aria-label={`Delete ${role.name}`}
                              disabled={deleteBlock !== null}
                              onClick={() => setDeleting(role)}
                            >
                              <Icons.trash />
                            </Button>
                          </span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
