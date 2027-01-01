import { Icons } from '@/components/icons';

export function Meta({ parts }: { parts: Array<string | null | undefined | false> }) {
  const text = parts.filter(Boolean).join(' · ');
  return text ? <p className='text-muted-foreground text-sm'>{text}</p> : null;
}

export function ExternalAnchor({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target='_blank'
      rel='noopener noreferrer'
      className='text-primary inline-flex items-center gap-1 text-sm font-medium hover:underline'
    >
      {children}
      <Icons.externalLink className='size-3.5' />
    </a>
  );
}
