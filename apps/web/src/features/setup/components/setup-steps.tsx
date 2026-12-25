import { Icons } from '@/components/icons';
import { cn } from '@/lib/utils';

export type SetupStep = 'code' | 'database' | 'admin' | 'options' | 'done';

const LABELS: Record<SetupStep, string> = {
  code: 'Setup code',
  database: 'Database',
  admin: 'Your account',
  options: 'Options',
  done: 'Finish'
};

export function SetupSteps({ steps, current }: { steps: SetupStep[]; current: SetupStep }) {
  const position = steps.indexOf(current);

  return (
    <nav aria-label='Setup progress'>
      <p className='text-muted-foreground text-sm sm:hidden'>
        Step {position + 1} of {steps.length}
      </p>
      <ol className='hidden flex-wrap items-center gap-x-4 gap-y-2 sm:flex'>
        {steps.map((step, index) => {
          const complete = index < position || current === 'done';
          return (
            <li
              key={step}
              aria-current={step === current ? 'step' : undefined}
              className={cn(
                'text-muted-foreground flex items-center gap-1.5 text-xs',
                step === current && 'text-foreground font-medium'
              )}
            >
              <span
                className={cn(
                  'flex size-5 items-center justify-center rounded-full border tabular-nums',
                  complete && 'bg-primary text-primary-foreground border-primary',
                  step === current && 'border-primary'
                )}
              >
                {complete ? <Icons.check aria-hidden className='size-3' /> : index + 1}
              </span>
              {LABELS[step]}
              {complete && <span className='sr-only'>(done)</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
