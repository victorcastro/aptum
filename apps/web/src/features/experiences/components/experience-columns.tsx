'use client';

import type { ColumnDef } from '@tanstack/react-table';

import { Icons } from '@/components/icons';
import { ActiveCell } from '@/components/section/active-cell';
import { Badge } from '@/components/ui/badge';
import { DataTableColumnHeader } from '@/components/ui/table/data-table-column-header';
import { locationLabel } from '@/features/profile/lib/profile';
import { updateExperience } from '@/lib/api/generated/endpoints/profile/profile';
import type { ExperienceRead } from '@/lib/api/generated/models';
import { EMPLOYMENT_TYPE_LABELS, WORK_MODE_LABELS } from '@/lib/labels';
import { formatMonthRange } from '@/lib/month';
import { CountryName } from '@/features/countries/components/country-name';
import { ExperienceRowActions } from './experience-row-actions';

export const experienceColumns: ColumnDef<ExperienceRead>[] = [
  {
    id: 'status',
    accessorFn: (row) => (row.is_active ? 'Active' : 'Inactive'),
    header: 'Status',
    cell: ({ row }) => (
      <ActiveCell
        section='experiences'
        id={row.original.id}
        active={row.original.is_active}
        label={row.original.position}
        update={updateExperience}
      />
    ),
    enableSorting: false,
    meta: { label: 'Status', width: 80 }
  },
  {
    id: 'position',
    accessorKey: 'position',
    header: ({ column }) => <DataTableColumnHeader column={column} title='Position' />,
    cell: ({ row }) => (
      <div className='flex flex-col gap-1'>
        <span className='font-medium'>{row.original.position}</span>
        <div className='flex flex-wrap gap-1'>
          {row.original.is_current && <Badge>Current</Badge>}
          {row.original.employment_type && (
            <Badge variant='outline'>{EMPLOYMENT_TYPE_LABELS[row.original.employment_type]}</Badge>
          )}
          {row.original.work_mode && (
            <Badge variant='outline'>{WORK_MODE_LABELS[row.original.work_mode]}</Badge>
          )}
        </div>
      </div>
    ),
    meta: {
      label: 'Position',
      placeholder: 'Filter positions…',
      variant: 'text',
      icon: Icons.text
    },
    enableColumnFilter: true
  },
  {
    id: 'employer',
    accessorFn: (row) => row.employer.name,
    header: ({ column }) => <DataTableColumnHeader column={column} title='Employer (hired by)' />,
    cell: ({ row }) => (
      <div className='flex flex-col'>
        <span>{row.original.employer.name}</span>
        {row.original.employer.is_consultancy && (
          <span className='text-muted-foreground text-xs'>Consultancy</span>
        )}
      </div>
    ),
    meta: { label: 'Employer' }
  },
  {
    id: 'client',
    accessorFn: (row) => row.client?.name ?? '',
    header: ({ column }) => <DataTableColumnHeader column={column} title='Client (worked at)' />,
    cell: ({ row }) =>
      row.original.client ? (
        row.original.client.name
      ) : (
        <span className='text-muted-foreground'>Direct, no client</span>
      ),
    meta: { label: 'Client' }
  },
  {
    id: 'start_date',
    accessorKey: 'start_date',
    header: ({ column }) => <DataTableColumnHeader column={column} title='Period' />,
    cell: ({ row }) => (
      <span className='whitespace-nowrap tabular-nums'>
        {formatMonthRange(row.original.start_date, row.original.end_date)}
      </span>
    ),
    meta: { label: 'Period' }
  },
  {
    id: 'location',
    accessorFn: (row) => locationLabel([row.location_city, row.location_country_code]),
    header: 'Location',
    cell: ({ row }) => {
      const { location_city: city, location_country_code: code } = row.original;
      if (!city && !code) return <span className='text-muted-foreground'>—</span>;
      return (
        <>
          {city}
          {city && code && ', '}
          <CountryName code={code} />
        </>
      );
    },
    enableSorting: false,
    meta: { label: 'Location' }
  },
  {
    id: 'actions',
    cell: ({ row }) => <ExperienceRowActions experience={row.original} />,
    enableSorting: false,
    enableHiding: false
  }
];
