'use client';

import type { ColumnDef } from '@tanstack/react-table';

import { Icons, type Icon } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle
} from '@/components/ui/empty';
import { DataTable } from '@/components/ui/table/data-table';
import { DataTableSkeleton } from '@/components/ui/table/data-table-skeleton';
import { DataTableToolbar } from '@/components/ui/table/data-table-toolbar';
import { useDataTable } from '@/hooks/use-data-table';
import { errorMessage } from '@/lib/api/errors';

type SectionEmptyProps = SectionTableProps<unknown>['empty'];

export function SectionLoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Alert variant='destructive'>
      <Icons.alertCircle />
      <AlertTitle>Could not load this section</AlertTitle>
      <AlertDescription>
        {errorMessage(error)}
        <div className='mt-3'>
          <Button size='sm' variant='outline' onClick={onRetry}>
            <Icons.refresh />
            Try again
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}

export function SectionEmpty({ icon: EmptyIcon, title, description, action }: SectionEmptyProps) {
  return (
    <Empty className='border'>
      <EmptyHeader>
        <EmptyMedia variant='icon'>
          <EmptyIcon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

interface SectionTableProps<TData> {
  // oxlint-disable-next-line typescript/no-explicit-any
  columns: ColumnDef<TData, any>[];
  data: TData[] | undefined;
  isPending: boolean;
  error: unknown;
  onRetry: () => void;
  empty: {
    icon: Icon;
    title: string;
    description: string;
    action?: React.ReactNode;
  };
  getRowClassName?: (row: TData) => string | undefined;
}

export function SectionTable<TData>({
  columns,
  data,
  isPending,
  error,
  onRetry,
  empty,
  getRowClassName
}: SectionTableProps<TData>) {
  if (isPending) {
    return (
      <DataTableSkeleton
        columnCount={columns.length}
        rowCount={5}
        filterCount={1}
        aria-label='Loading'
      />
    );
  }

  if (error || !data) return <SectionLoadError error={error} onRetry={onRetry} />;

  if (data.length === 0) return <SectionEmpty {...empty} />;

  return <LoadedTable columns={columns} data={data} getRowClassName={getRowClassName} />;
}

function LoadedTable<TData>({
  columns,
  data,
  getRowClassName
}: Pick<SectionTableProps<TData>, 'columns' | 'getRowClassName'> & { data: TData[] }) {
  const { table } = useDataTable({
    data,
    columns,
    clientSide: true,
    pageCount: -1,
    initialState: { columnPinning: { right: ['actions'] } }
  });

  return (
    <div className='flex min-h-[26rem] flex-1 flex-col'>
      <DataTable table={table} getRowClassName={getRowClassName}>
        <DataTableToolbar table={table} />
      </DataTable>
    </div>
  );
}
