'use client';

import { TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export interface FormSectionTab {
  id: string;
  title: string;
  fields: readonly string[];
  invalid?: boolean;
}

export function FormSection({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <TabsContent
      value={id}
      keepMounted
      data-form-section={id}
      className='focus-visible:ring-ring/50 flex flex-col gap-5 rounded-sm pt-5 focus-visible:ring-2 [[hidden]]:hidden'
    >
      {children}
    </TabsContent>
  );
}

export function FormSectionTabs({ sections }: { sections: readonly FormSectionTab[] }) {
  return (
    <div className='shrink-0 overflow-x-auto border-b px-2'>
      <TabsList
        variant='line'
        aria-label='Form sections'
        className='p-0 group-data-horizontal/tabs:h-10'
      >
        {sections.map(({ id, title, invalid }) => (
          <TabsTrigger
            key={id}
            value={id}
            aria-label={invalid ? `${title} (has errors)` : undefined}
            className='after:bg-primary h-full px-2 group-data-horizontal/tabs:after:bottom-0'
          >
            {title}
            {invalid && <span aria-hidden className='bg-destructive size-1.5 rounded-full' />}
          </TabsTrigger>
        ))}
      </TabsList>
    </div>
  );
}
