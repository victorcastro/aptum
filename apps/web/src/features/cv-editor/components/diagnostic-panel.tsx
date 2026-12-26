import { Icons, type Icon } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  SECTION_LABELS,
  countBySeverity,
  type Diagnostic,
  type DiagnosticSection,
  type DiagnosticSeverity
} from '../lib/cv-diagnostics';

const SEVERITY_STYLE: Record<
  DiagnosticSeverity,
  { label: string; icon: Icon; text: string; badge: string; pulse?: string }
> = {
  error: {
    label: 'Errors',
    icon: Icons.alertCircle,
    text: 'text-destructive',
    badge: 'bg-destructive/10 text-destructive',
    pulse: 'bg-destructive/40'
  },
  warning: {
    label: 'Warnings',
    icon: Icons.warning,
    text: 'text-amber-600 dark:text-amber-400',
    badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    pulse: 'bg-amber-500/40'
  },
  info: {
    label: 'Suggestions',
    icon: Icons.info,
    text: 'text-muted-foreground',
    badge: 'bg-muted text-muted-foreground'
  }
};

const FIX_LABELS: Partial<Record<DiagnosticSeverity, string>> = {
  error: 'Fix error',
  warning: 'Fix warning'
};

const FIX_STYLES: Partial<Record<DiagnosticSeverity, string>> = {
  error: 'bg-destructive text-white hover:bg-destructive/90',
  warning: 'bg-amber-500 text-black hover:bg-amber-500/90'
};

const SEVERITIES: DiagnosticSeverity[] = ['error', 'warning', 'info'];

export const sectionAnchor = (section: DiagnosticSection) => `diagnostic-${section}`;

function DiagnosticLine({
  diagnostic,
  showItem = true
}: {
  diagnostic: Diagnostic;
  showItem?: boolean;
}) {
  const style = SEVERITY_STYLE[diagnostic.severity];
  const SeverityIcon = style.icon;
  return (
    <li className='flex items-start gap-2 text-sm' data-severity={diagnostic.severity}>
      <SeverityIcon className={cn('mt-0.5 size-4 shrink-0', style.text)} />
      <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
        <span>
          {showItem && diagnostic.item && <span className='font-medium'>{diagnostic.item}: </span>}
          {diagnostic.message}
        </span>
        {FIX_LABELS[diagnostic.severity] && (
          <Button
            type='button'
            size='xs'
            className={cn('self-end', FIX_STYLES[diagnostic.severity])}
          >
            {FIX_LABELS[diagnostic.severity]}
          </Button>
        )}
      </div>
    </li>
  );
}

export function DiagnosticBubble({
  diagnostics,
  title,
  compact = false
}: {
  diagnostics: Diagnostic[];
  title: string;
  compact?: boolean;
}) {
  if (diagnostics.length === 0) return null;
  const worst = SEVERITIES.find((severity) =>
    diagnostics.some((diagnostic) => diagnostic.severity === severity)
  )!;
  const style = SEVERITY_STYLE[worst];
  const BubbleIcon = style.icon;
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${diagnostics.length} diagnostics in ${title.toLowerCase()}`}
        className={cn(
          'relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors',
          compact ? 'size-6 align-middle' : 'size-8',
          style.badge,
          'hover:brightness-95'
        )}
      >
        {style.pulse && (
          <span
            aria-hidden
            className={cn(
              'absolute inset-0 animate-ping rounded-full motion-reduce:hidden',
              style.pulse
            )}
          />
        )}
        <BubbleIcon className={cn('relative', compact ? 'size-4' : 'size-5')} />
        <span
          className={cn(
            'bg-background absolute -top-1 -right-1 flex min-w-4 items-center justify-center rounded-full border px-1 text-[10px] leading-4 font-semibold',
            style.text
          )}
        >
          {diagnostics.length}
        </span>
      </PopoverTrigger>
      <PopoverContent align='end' className='w-80 max-w-[calc(100vw-2rem)] gap-2 p-3'>
        <p className='text-sm font-semibold'>
          {compact ? title : `${title}: ${diagnostics.length} to review`}
        </p>
        <ul className='flex max-h-72 flex-col gap-2 overflow-y-auto'>
          {diagnostics.map((diagnostic) => (
            <DiagnosticLine key={diagnostic.id} diagnostic={diagnostic} showItem={!compact} />
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

export function DiagnosticPanel({ diagnostics }: { diagnostics: Diagnostic[] }) {
  const counts = countBySeverity(diagnostics);
  const sections = Object.keys(SECTION_LABELS) as DiagnosticSection[];
  return (
    <Card role='region' aria-label='CV diagnostic' className='border-primary/40 border-dashed'>
      <CardHeader>
        <CardTitle className='flex flex-wrap items-center gap-2 text-lg'>
          <Icons.search className='text-muted-foreground size-5' />
          CV diagnostic
          <Badge variant='outline'>Mock data</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        <ul className='flex flex-wrap gap-2'>
          {SEVERITIES.map((severity) => {
            const style = SEVERITY_STYLE[severity];
            return (
              <li
                key={severity}
                className={cn(
                  'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium',
                  style.badge
                )}
              >
                <style.icon className='size-4' />
                {counts[severity]} {style.label.toLowerCase()}
              </li>
            );
          })}
        </ul>
        <ul className='grid gap-2 text-sm sm:grid-cols-2'>
          {sections.map((section) => {
            const found = diagnostics.filter((diagnostic) => diagnostic.section === section);
            const worst = SEVERITIES.find((severity) =>
              found.some((diagnostic) => diagnostic.severity === severity)
            );
            const WorstIcon = worst ? SEVERITY_STYLE[worst].icon : Icons.check;
            return (
              <li key={section}>
                <a
                  href={`#${sectionAnchor(section)}`}
                  className='hover:bg-muted flex items-center justify-between gap-2 rounded-md px-2 py-1'
                >
                  <span className='flex items-center gap-2'>
                    <WorstIcon
                      className={cn(
                        'size-4',
                        worst ? SEVERITY_STYLE[worst].text : 'text-emerald-600'
                      )}
                    />
                    {SECTION_LABELS[section]}
                  </span>
                  <span className='text-muted-foreground'>
                    {found.length === 0 ? 'OK' : found.length}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
