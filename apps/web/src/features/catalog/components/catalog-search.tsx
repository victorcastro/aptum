'use client';

import { Icons } from '@/components/icons';
import { SectionEmpty, SectionLoadError } from '@/components/section/section-table';
import { Skeleton } from '@/components/ui/skeleton';

interface CatalogResultsProps<TItem> {
  term: string;
  query: {
    data: TItem[] | undefined;
    isPending: boolean;
    isError: boolean;
    error: unknown;
    refetch: () => unknown;
  };
  noun: string;
  browsable?: boolean;
  children: (items: TItem[]) => React.ReactNode;
}

export function CatalogResults<TItem>({
  term,
  query,
  noun,
  browsable = false,
  children
}: CatalogResultsProps<TItem>) {
  if (!term && !browsable) {
    return (
      <SectionEmpty
        icon={Icons.search}
        title={`Search ${noun}`}
        description={`Type a name to find ${noun} in the shared catalog.`}
      />
    );
  }
  if (query.isPending) return <Skeleton aria-label='Loading' className='h-40 w-full' />;
  if (query.isError) {
    return <SectionLoadError error={query.error} onRetry={() => void query.refetch()} />;
  }
  if (!query.data || query.data.length === 0) {
    return (
      <SectionEmpty
        icon={Icons.search}
        title={term ? `No ${noun} found` : `No ${noun} yet`}
        description={term ? 'Try another name.' : `The shared catalog has no ${noun}.`}
      />
    );
  }
  return children(query.data);
}
