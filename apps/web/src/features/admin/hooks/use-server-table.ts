'use client';

import type { ColumnDef } from '@tanstack/react-table';

import { useDataTable } from '@/hooks/use-data-table';
import { DEFAULT_PAGE_SIZE, pageCount } from '../lib/admin-table';

interface UseServerTableProps<TData> {
  // oxlint-disable-next-line typescript/no-explicit-any
  columns: ColumnDef<TData, any>[];
  data: TData[];
  total: number;
  perPage: number;
}

export function useServerTable<TData>({
  columns,
  data,
  total,
  perPage
}: UseServerTableProps<TData>) {
  return useDataTable({
    data,
    columns,
    rowCount: total,
    pageCount: pageCount(total, perPage),
    initialState: { pagination: { pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE } },
    shallow: true
  });
}
