import { Icons } from '@/components/icons';
import { cn } from '@/lib/utils';
import { describeChanges, formatChangeValue, humanizeKey } from '../lib/admin-table';

const ADDED = 'rounded bg-emerald-500/10 px-1 text-emerald-700 dark:text-emerald-400';
const REMOVED = 'bg-destructive/10 text-destructive rounded px-1 line-through';

function CodeList({
  codes,
  className,
  label
}: {
  codes: string[];
  className?: string;
  label?: string;
}) {
  return (
    <ul aria-label={label} className='flex flex-wrap gap-1'>
      {codes.map((code) => (
        <li key={code} className={cn('font-mono text-xs', className)}>
          {code}
        </li>
      ))}
    </ul>
  );
}

const isCodeList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string');

export function AuditChanges({ changes }: { changes: Record<string, unknown> }) {
  const { fields, sets, notes } = describeChanges(changes);
  if (fields.length === 0 && sets.length === 0 && notes.length === 0) {
    return <span className='text-muted-foreground'>No details</span>;
  }

  return (
    <dl className='grid gap-1 text-sm'>
      {fields.map(({ field, before, after }) => (
        <div key={field} className='flex flex-wrap items-center gap-x-2'>
          <dt className='text-muted-foreground'>{humanizeKey(field)}</dt>
          <dd className='flex flex-wrap items-center gap-1'>
            <span className={REMOVED}>{formatChangeValue(before)}</span>
            <Icons.arrowRight aria-label='changed to' className='size-3' />
            <span className={ADDED}>{formatChangeValue(after)}</span>
          </dd>
        </div>
      ))}
      {sets.map(({ field, added, removed }) => (
        <div key={field} className='flex flex-wrap items-start gap-x-2'>
          <dt className='text-muted-foreground'>{humanizeKey(field)}</dt>
          <dd className='flex flex-col gap-1'>
            {added.length > 0 && <CodeList label='Added' codes={added} className={ADDED} />}
            {removed.length > 0 && <CodeList label='Removed' codes={removed} className={REMOVED} />}
          </dd>
        </div>
      ))}
      {notes.map(({ key, value }) => (
        <div key={key} className='flex flex-wrap items-start gap-x-2'>
          <dt className='text-muted-foreground'>{humanizeKey(key)}</dt>
          <dd>
            {isCodeList(value) ? (
              <CodeList codes={value} className='bg-muted rounded px-1' />
            ) : (
              formatChangeValue(value)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
