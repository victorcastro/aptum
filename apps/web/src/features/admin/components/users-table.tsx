'use client';

import { keepPreviousData } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { parseAsArrayOf, parseAsInteger, parseAsString, useQueryStates } from 'nuqs';
import { useMemo, useState } from 'react';

import { Icons } from '@/components/icons';
import { SectionLoadError } from '@/components/section/section-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/table/data-table';
import { DataTableColumnHeader } from '@/components/ui/table/data-table-column-header';
import { DataTableSkeleton } from '@/components/ui/table/data-table-skeleton';
import { DataTableToolbar } from '@/components/ui/table/data-table-toolbar';
import { usePermissions } from '@/features/auth/hooks/use-current-user';
import { useListRoles, useListUsers } from '@/lib/api/generated/endpoints/admin/admin';
import type { AdminUserRead } from '@/lib/api/generated/models';
import { userManageBlock } from '@/features/roles/lib/role-policy';
import { formatDate } from '@/lib/format';
import { toOptions } from '@/lib/labels';
import { useServerTable } from '../hooks/use-server-table';
import {
  ACTIVE_FILTER_LABELS,
  DEFAULT_PAGE_SIZE,
  toUsersParams,
  withoutEmpty
} from '../lib/admin-table';
import { AdminSearchInput } from './admin-search-input';
import { CreateUserDialog } from './create-user-dialog';
import { ResetPasswordDialog } from './reset-password-dialog';
import { UserActiveCell, UserRoleCell } from './user-access-cells';

const filterParsers = {
  role: parseAsArrayOf(parseAsString, ','),
  is_active: parseAsArrayOf(parseAsString, ','),
  q: parseAsString,
  page: parseAsInteger.withDefault(1),
  perPage: parseAsInteger.withDefault(DEFAULT_PAGE_SIZE)
};

export function UsersTable() {
  const [filters, setFilters] = useQueryStates(filterParsers);
  const users = useListUsers(withoutEmpty(toUsersParams(filters)), {
    query: { placeholderData: keepPreviousData }
  });
  const { user: me, can } = usePermissions();
  const canManageRoles = can('user:manage_roles');
  const canDeactivate = can('user:deactivate');
  const canReadRoles = can('role:read');
  const canCreate = can('user:create');
  const canResetPassword = can('user:reset_password');
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState<AdminUserRead | null>(null);
  const roles = useListRoles({ query: { enabled: canReadRoles } });
  const roleList = useMemo(() => roles.data ?? [], [roles.data]);

  const columns = useMemo<ColumnDef<AdminUserRead>[]>(
    () => [
      {
        id: 'email',
        accessorKey: 'email',
        header: ({ column }) => <DataTableColumnHeader column={column} title='Email' />,
        cell: ({ row }) => (
          <span className='flex items-center gap-2'>
            <span className='truncate'>{row.original.email}</span>
            {row.original.id === me?.id && <Badge variant='secondary'>You</Badge>}
          </span>
        ),
        enableSorting: false,
        enableHiding: false
      },
      {
        id: 'role',
        accessorKey: 'role',
        header: ({ column }) => <DataTableColumnHeader column={column} title='Role' />,
        cell: ({ row }) => (
          <UserRoleCell
            user={row.original}
            editable={canManageRoles && canReadRoles}
            isSelf={row.original.id === me?.id}
            me={me}
            roles={roleList}
          />
        ),
        meta: {
          label: 'Role',
          variant: 'select',
          options: roleList.map((role) => ({ value: role.name, label: role.name }))
        },
        enableColumnFilter: canReadRoles,
        enableSorting: false
      },
      {
        id: 'is_active',
        accessorKey: 'is_active',
        header: ({ column }) => <DataTableColumnHeader column={column} title='Status' />,
        cell: ({ row }) => (
          <UserActiveCell
            user={row.original}
            editable={canDeactivate}
            isSelf={row.original.id === me?.id}
          />
        ),
        meta: { label: 'Status', variant: 'select', options: toOptions(ACTIVE_FILTER_LABELS) },
        enableColumnFilter: true,
        enableSorting: false
      },
      {
        id: 'created_at',
        accessorKey: 'created_at',
        header: ({ column }) => <DataTableColumnHeader column={column} title='Joined' />,
        cell: ({ row }) => formatDate(row.original.created_at, { month: 'short' }),
        enableSorting: false
      },
      ...(canResetPassword
        ? [
            {
              id: 'actions',
              header: () => <span className='sr-only'>Actions</span>,
              cell: ({ row }) => {
                const isSelf = row.original.id === me?.id;
                const block = isSelf
                  ? 'Change your own password in Settings'
                  : userManageBlock(
                      me,
                      roleList.find((role) => role.name === row.original.role)
                    );
                return (
                  <Button
                    size='sm'
                    variant='ghost'
                    disabled={block !== null}
                    title={block ?? undefined}
                    aria-label={`Reset password of ${row.original.email}`}
                    onClick={() => setResetting(row.original)}
                  >
                    <Icons.lock />
                    Reset password
                  </Button>
                );
              },
              enableSorting: false,
              enableHiding: false
            } satisfies ColumnDef<AdminUserRead>
          ]
        : [])
    ],
    [me, canManageRoles, canDeactivate, canReadRoles, canResetPassword, roleList]
  );

  const { table } = useServerTable({
    columns,
    data: users.data?.items ?? [],
    total: users.data?.total ?? 0,
    perPage: filters.perPage
  });

  if (users.isPending || (canReadRoles && roles.isPending)) {
    return (
      <DataTableSkeleton
        columnCount={canResetPassword ? 5 : 4}
        rowCount={5}
        filterCount={3}
        aria-label='Loading'
      />
    );
  }
  if (users.isError) {
    return <SectionLoadError error={users.error} onRetry={() => void users.refetch()} />;
  }

  return (
    <div className='flex min-h-[26rem] flex-1 flex-col gap-4'>
      {canCreate && (
        <div>
          <Button size='sm' onClick={() => setCreating(true)}>
            <Icons.userPlus />
            New user
          </Button>
        </div>
      )}
      <DataTable table={table}>
        <DataTableToolbar table={table}>
          <AdminSearchInput
            label='Search by email'
            value={filters.q ?? ''}
            onChange={(q) => void setFilters({ q: q || null, page: 1 })}
          />
          {!canReadRoles && (
            <AdminSearchInput
              label='Filter by role'
              className='w-40'
              value={filters.role?.[0] ?? ''}
              onChange={(role) => void setFilters({ role: role ? [role] : null, page: 1 })}
            />
          )}
        </DataTableToolbar>
      </DataTable>
      {creating && <CreateUserDialog me={me} roles={roleList} onClose={() => setCreating(false)} />}
      {resetting && <ResetPasswordDialog user={resetting} onClose={() => setResetting(null)} />}
    </div>
  );
}
