import { Icons } from '@/components/icons';
import { ThemeModeToggle } from '@/components/themes/theme-mode-toggle';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function AuthShell({
  title,
  description,
  brand = 'Aptum',
  wide = false,
  children
}: {
  title: string;
  description: string;
  brand?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main className='relative flex min-h-svh flex-col items-center justify-center gap-6 px-4 py-16'>
      <div className='absolute top-4 right-4'>
        <ThemeModeToggle />
      </div>
      <div className='flex max-w-full items-center gap-2 text-lg font-semibold'>
        <div className='bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-lg'>
          <Icons.post className='size-4' />
        </div>
        <span className='truncate'>{brand}</span>
      </div>
      <Card className={cn('w-full', wide ? 'max-w-xl' : 'max-w-sm')}>
        <CardHeader>
          <CardTitle className='text-xl' role='heading' aria-level={1}>
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className='flex flex-col gap-4'>{children}</CardContent>
      </Card>
    </main>
  );
}
