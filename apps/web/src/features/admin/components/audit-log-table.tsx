'use client';

import { keepPreviousData } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { parseAsArrayOf, parseAsInteger, parseAsString, useQueryStates } from 'nuqs';

import { SectionLoadError } from '@/components/section/section-table';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/table/data-table';
import { DataTableColumnHeader } from '@/components/ui/table/data-table-column-header';
import { DataTableSkeleton } from '@/components/ui/table/data-table-skeleton';
import { DataTableToolbar } from '@/components/ui/table/data-table-toolbar';
import { useListAuditLogs } from '@/lib/api/generated/endpoints/admin/admin';
import type { AuditLogRead } from '@/lib/api/generated/models';
import { formatDate } from '@/lib/format';
import { toOptions } from '@/lib/labels';
import { useServerTable } from '../hooks/use-server-table';
import {
  AUDIT_ACTION_LABELS,
  AUDIT_ENTITY_LABELS,
  DEFAULT_PAGE_SIZE,
  toAuditParams,
  withoutEmpty
} from '../lib/admin-table';
import { AdminSearchInput } from './admin-search-input';
import { AuditChanges } from './audit-changes';

const filterParsers = {
  entity_type: parseAsArrayOf(parseAsString, ','),
  action: parseAsArrayOf(parseAsString, ','),
  created_at: parseAsArrayOf(parseAsString, ','),
  entity_id: parseAsString,
  actor_user_id: parseAsString,
  page: parseAsInteger.withDefault(1),
  perPage: parseAsInteger.withDefault(DEFAULT_PAGE_SIZE)
};

const labelOf = (labels: Record<string, string>, value: string) => labels[value] ?? value;

const columns: ColumnDef<AuditLogRead>[] = [
  {
    id: 'created_at',
    accessorKey: 'created_at',
    header: ({ column }) => <DataTableColumnHeader column={column} title='When' />,
    cell: ({ row }) => (
      <time dateTime={row.original.created_at} className='whitespace-nowrap'>
        {formatDate(row.original.created_at, {
          month: 'short',
          hour: '2-digit',
          minute: '2-digit'
        })}
      </time>
    ),
    meta: { label: 'Date', variant: 'dateRange' },
    enableColumnFilter: true,
    enableSorting: false,
    enableHiding: false
  },
  {
    id: 'action',
    accessorKey: 'action',
    header: ({ column }) => <DataTableColumnHeader column={column} title='Action' />,
    cell: ({ row }) => (
      <Badge variant='outline'>{labelOf(AUDIT_ACTION_LABELS, row.original.action)}</Badge>
    ),
    meta: { label: 'Action', variant: 'select', options: toOptions(AUDIT_ACTION_LABELS) },
    enableColumnFilter: true,
    enableSorting: false
  },
  {
    id: 'entity_type',
    accessorKey: 'entity_type',
    header: ({ column }) => <DataTableColumnHeader column={column} title='Entity' />,
    cell: ({ row }) => (
      <span className='whitespace-nowrap'>
        {labelOf(AUDIT_ENTITY_LABELS, row.original.entity_type)} #{row.original.entity_id}
      </span>
    ),
    meta: { label: 'Entity', variant: 'select', options: toOptions(AUDIT_ENTITY_LABELS) },
    enableColumnFilter: true,
    enableSorting: false
  },
  {
    id: 'actor_user_id',
    accessorKey: 'actor_user_id',
    header: ({ column }) => <DataTableColumnHeader column={column} title='By' />,
    cell: ({ row }) =>
      row.original.actor_user_id === null ? (
        <span className='text-muted-foreground'>System</span>
      ) : (
        <span className='whitespace-nowrap'>User #{row.original.actor_user_id}</span>
      ),
    enableSorting: false
  },
  {
    id: 'changes',
    accessorKey: 'changes',
    header: ({ column }) => <DataTableColumnHeader column={column} title='Changes' />,
    cell: ({ row }) => <AuditChanges changes={row.original.changes} />,
    enableSorting: false
  }
];

export function AuditLogTable() {
  const [filters, setFilters] = useQueryStates(filterParsers);
  const logs = useListAuditLogs(withoutEmpty(toAuditParams(filters)), {
    query: { placeholderData: keepPreviousData }
  });

  const { table } = useServerTable({
    columns,
    data: logs.data?.items ?? [],
    total: logs.data?.total ?? 0,
    perPage: filters.perPage
  });

  if (logs.isPending) {
    return <DataTableSkeleton columnCount={5} rowCount={5} filterCount={3} aria-label='Loading' />;
  }
  if (logs.isError) {
    return <SectionLoadError error={logs.error} onRetry={() => void logs.refetch()} />;
  }

  return (
    <div className='flex min-h-[26rem] flex-1 flex-col'>
      <DataTable table={table}>
        <DataTableToolbar table={table}>
          <AdminSearchInput
            type='number'
            label='Entity id'
            className='w-32'
            value={filters.entity_id ?? ''}
            onChange={(value) => void setFilters({ entity_id: value || null, page: 1 })}
          />
          <AdminSearchInput
            type='number'
            label='Actor user id'
            className='w-36'
            value={filters.actor_user_id ?? ''}
            onChange={(value) => void setFilters({ actor_user_id: value || null, page: 1 })}
          />
        </DataTableToolbar>
      </DataTable>
    </div>
  );
}
