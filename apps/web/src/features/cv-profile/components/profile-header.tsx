'use client';

import Link from 'next/link';

import { Icons, type Icon } from '@/components/icons';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useCountryName } from '@/features/countries/hooks/use-countries';
import {
  availabilityTags,
  headerLinks,
  locationWithTimezoneLabel
} from '@/features/profile/lib/cv-header';
import { fullName } from '@/features/profile/lib/profile';
import type { ProfileRead } from '@/lib/api/generated/models';
import { initials } from '../lib/cv-profile';

function ContactItem({ icon: ItemIcon, children }: { icon: Icon; children: React.ReactNode }) {
  return (
    <li className='flex min-w-0 items-center gap-1.5'>
      <ItemIcon className='size-4 shrink-0' />
      <span className='truncate'>{children}</span>
    </li>
  );
}

const LINK_ICONS: Partial<Record<string, Icon>> = {
  linkedin: Icons.linkedin,
  github: Icons.github,
  portfolio: Icons.world
};

function ExternalLink({
  href,
  icon: LinkIcon,
  label
}: {
  href: string;
  icon: Icon;
  label: string;
}) {
  return (
    <a
      href={href}
      target='_blank'
      rel='noopener noreferrer'
      className={buttonVariants({ variant: 'outline', size: 'sm' })}
    >
      <LinkIcon />
      {label}
    </a>
  );
}

export function ProfileHeader({
  profile,
  onEdit,
  exportHref
}: {
  profile: ProfileRead;
  onEdit?: () => void;
  exportHref?: string;
}) {
  const links = headerLinks(profile.links);
  const countryName = useCountryName();
  const name = fullName(profile);
  const location = locationWithTimezoneLabel(profile, countryName);
  const tags = availabilityTags(profile, countryName);

  return (
    <Card>
      <CardContent className='flex flex-col gap-4'>
        <div className='flex flex-wrap items-start justify-between gap-4'>
          <div className='flex min-w-0 items-center gap-4'>
            <Avatar className='size-16'>
              <AvatarFallback className='bg-primary text-primary-foreground text-xl font-semibold'>
                {initials(name) || <Icons.user className='size-7' />}
              </AvatarFallback>
            </Avatar>
            <div className='min-w-0'>
              <h1 className='text-2xl font-semibold tracking-tight text-balance'>
                {name || 'Your name'}
              </h1>
              <p className='text-base'>
                {profile.headline || (
                  <span className='text-muted-foreground'>
                    Add a headline to introduce yourself
                  </span>
                )}
              </p>
            </div>
          </div>
          {(onEdit || exportHref) && (
            <div className='flex flex-wrap gap-2'>
              {onEdit && (
                <Button variant='outline' size='sm' onClick={onEdit}>
                  <Icons.edit />
                  Edit header
                </Button>
              )}
              {exportHref && (
                <Link href={exportHref} className={buttonVariants({ size: 'sm' })}>
                  <Icons.download />
                  Export
                </Link>
              )}
            </div>
          )}
        </div>

        <ul className='text-muted-foreground flex flex-wrap gap-x-5 gap-y-1 text-sm'>
          {location && <ContactItem icon={Icons.location}>{location}</ContactItem>}
          {profile.contact_email && (
            <ContactItem icon={Icons.mail}>{profile.contact_email}</ContactItem>
          )}
          {profile.phone && <ContactItem icon={Icons.phone}>{profile.phone}</ContactItem>}
        </ul>

        {tags.length > 0 && (
          <div className='flex flex-wrap gap-2'>
            {tags.map((tag) => (
              <Badge key={tag} variant='secondary'>
                {tag}
              </Badge>
            ))}
          </div>
        )}

        {links.length > 0 && (
          <div className='flex flex-wrap gap-2'>
            {links.map((link) => (
              <ExternalLink
                key={link.href}
                href={link.href}
                icon={LINK_ICONS[link.kind] ?? Icons.world}
                label={link.label}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
