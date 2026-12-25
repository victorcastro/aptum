import { Icons } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { ProfileRead } from '@/lib/api/generated/models';
import { completenessChecks, type CompletenessTarget } from '../lib/completeness';

export function CompletenessCard({
  profile,
  onOpen
}: {
  profile: ProfileRead;
  onOpen: (target: CompletenessTarget) => void;
}) {
  const checks = completenessChecks(profile);
  const pending = checks.filter((check) => !check.done);
  if (pending.length === 0) return null;
  const done = checks.length - pending.length;

  return (
    <Card role='region' aria-label='Complete your CV'>
      <CardContent className='flex flex-col gap-4'>
        <Progress value={done} max={checks.length} aria-label='CV completeness'>
          <h2 className='text-sm font-medium'>Complete your CV</h2>
          <span className='text-muted-foreground ml-auto text-sm tabular-nums'>
            {done} of {checks.length} done
          </span>
        </Progress>
        <ul className='flex flex-wrap gap-2'>
          {pending.map(({ id, label, target }) => (
            <li key={id}>
              <Button variant='outline' size='sm' onClick={() => onOpen(target)}>
                <Icons.add />
                {label}
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
