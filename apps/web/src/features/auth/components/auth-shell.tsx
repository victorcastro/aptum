import { AptumIcon, AptumLogo } from '@/components/brand';
import { ThemeModeToggle } from '@/components/themes/theme-mode-toggle';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const DEFAULT_BRAND = 'Aptum';

export function AuthShell({
  title,
  description,
  brand = DEFAULT_BRAND,
  wide = false,
  notice,
  aside,
  children
}: {
  title: string;
  description: string;
  brand?: string;
  wide?: boolean;
  notice?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className='relative flex min-h-svh flex-col items-center justify-center gap-6 px-4 py-16'>
      <div className='absolute top-4 right-4'>
        <ThemeModeToggle />
      </div>
      {brand === DEFAULT_BRAND ? (
        <AptumLogo className='h-10' />
      ) : (
        <div className='flex max-w-full items-center gap-2 text-lg font-semibold'>
          <AptumIcon className='h-9' />
          <span className='truncate'>{brand}</span>
        </div>
      )}
      <Card className={cn('w-full', wide ? 'max-w-xl' : 'max-w-sm')}>
        <CardHeader>
          <CardTitle className='text-xl' role='heading' aria-level={1}>
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className='flex flex-col gap-4'>{children}</CardContent>
      </Card>
      {notice}
      {aside}
    </main>
  );
}
