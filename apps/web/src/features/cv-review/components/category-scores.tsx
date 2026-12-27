import { Progress } from '@/components/ui/progress';
import type { ReviewCategoryScore } from '@/lib/api/generated/models';
import { CATEGORY_LABELS } from '../lib/review';

export function CategoryScores({ categories }: { categories: readonly ReviewCategoryScore[] }) {
  return (
    <section aria-label='Your score by part' className='flex min-w-0 flex-col gap-3'>
      <h3 className='font-medium'>Your score by part</h3>
      <ul className='flex flex-col gap-4'>
        {categories.map(({ code, score, weight }) => (
          <li key={code}>
            <Progress
              value={score}
              aria-label={CATEGORY_LABELS[code]}
              aria-valuetext={`${score ?? 0} out of 100`}
              className='gap-x-3 gap-y-1.5'
            >
              <span className='min-w-0 flex-1 text-sm'>{CATEGORY_LABELS[code]}</span>
              <span className='text-sm font-medium tabular-nums'>{score ?? '–'}</span>
              <span className='text-muted-foreground order-last text-xs'>
                {weight}% of your score
              </span>
            </Progress>
          </li>
        ))}
      </ul>
    </section>
  );
}
