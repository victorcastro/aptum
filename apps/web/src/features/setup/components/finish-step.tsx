import { buttonVariants } from '@/components/ui/button';
import { LOGIN_PATH } from '@/lib/auth/constants';
import { StepActions, StepHeading } from './step-layout';

export function FinishStep({ existing, email }: { existing: boolean; email: string }) {
  return (
    <div className='flex flex-col gap-4'>
      <StepHeading
        title={existing ? 'Aptum was already installed' : 'Aptum is ready'}
        description={
          existing
            ? 'It already has accounts, so no new one was created. Sign in with yours.'
            : `Sign in with ${email} to start.`
        }
      />
      <StepActions>
        <a href={LOGIN_PATH} className={buttonVariants()}>
          Go to sign in
        </a>
      </StepActions>
    </div>
  );
}
