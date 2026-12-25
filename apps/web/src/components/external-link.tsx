import { Icons } from '@/components/icons';

export function ExternalLink({ href, children }: { href: string; children?: React.ReactNode }) {
  const label = children ?? href.replace(/^https?:\/\//, '');
  if (!/^https?:\/\//i.test(href)) return <span className='break-all'>{label}</span>;

  return (
    <a
      href={href}
      target='_blank'
      rel='noopener noreferrer'
      className='text-primary inline-flex max-w-full items-center gap-1 underline-offset-4 hover:underline'
    >
      <span className='truncate'>{label}</span>
      <Icons.externalLink className='size-3.5 shrink-0' aria-hidden />
      <span className='sr-only'>(opens in a new tab)</span>
    </a>
  );
}
