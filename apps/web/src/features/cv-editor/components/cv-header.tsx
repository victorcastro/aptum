'use client';

import { Icons, type Icon } from '@/components/icons';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { CardContent } from '@/components/ui/card';
import { useCountryName } from '@/features/countries/hooks/use-countries';
import { ReviewedCard, ReviewMark } from '@/features/cv-review/components/reviewed-part';
import {
  availabilityTags,
  headerLinks,
  locationWithTimezoneLabel
} from '@/features/cvs/lib/cv-header';
import { fullName } from '@/lib/cvs/full-name';
import type { CVRead } from '@/lib/api/generated/models';
import { initials } from '../lib/cv-entries';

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

export function CvHeader({ cv, onEdit }: { cv: CVRead; onEdit: () => void }) {
  const links = headerLinks(cv.links);
  const countryName = useCountryName();
  const name = fullName(cv);
  const location = locationWithTimezoneLabel(cv, countryName);
  const tags = availabilityTags(cv, countryName);

  return (
    <ReviewedCard section='header'>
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
                {cv.headline || (
                  <span className='text-muted-foreground'>
                    Add a headline to introduce yourself
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className='flex flex-wrap items-center gap-2'>
            <ReviewMark section='header' name='Header' />
            <Button variant='outline' size='sm' onClick={onEdit}>
              <Icons.edit />
              Edit header
            </Button>
          </div>
        </div>

        <ul className='text-muted-foreground flex flex-wrap gap-x-5 gap-y-1 text-sm'>
          {location && <ContactItem icon={Icons.location}>{location}</ContactItem>}
          {cv.contact_email && <ContactItem icon={Icons.mail}>{cv.contact_email}</ContactItem>}
          {cv.phone && <ContactItem icon={Icons.phone}>{cv.phone}</ContactItem>}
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
    </ReviewedCard>
  );
}
