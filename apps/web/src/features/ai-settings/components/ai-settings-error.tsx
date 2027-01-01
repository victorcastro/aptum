import { Icons } from '@/components/icons';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export interface AiFailure {
  title: string;
  detail: string;
}

export function AiSettingsError({ title, detail }: AiFailure) {
  return (
    <Alert variant='destructive'>
      <Icons.alertCircle />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{detail}</AlertDescription>
    </Alert>
  );
}
