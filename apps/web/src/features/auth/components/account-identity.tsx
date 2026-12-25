import { Avatar, AvatarBadge, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

function initials(name: string | null | undefined, email: string): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (words[0] ?? email).slice(0, 2).toUpperCase();
}

export function AccountAvatar({
  name,
  email,
  size = 'default',
  current = false
}: {
  name?: string | null;
  email: string;
  size?: 'default' | 'sm' | 'lg';
  current?: boolean;
}) {
  return (
    <Avatar size={size}>
      <AvatarFallback className={cn(current && 'bg-primary text-primary-foreground font-medium')}>
        {initials(name, email)}
      </AvatarFallback>
      {current && <AvatarBadge className='bg-emerald-500' aria-label='Current account' />}
    </Avatar>
  );
}

export function AccountText({
  name,
  email,
  className
}: {
  name?: string | null;
  email: string;
  className?: string;
}) {
  return (
    <div className={cn('grid min-w-0 flex-1 text-left leading-tight', className)}>
      <span className='truncate text-sm font-medium'>{name || email}</span>
      {name && <span className='text-muted-foreground truncate text-xs'>{email}</span>}
    </div>
  );
}
