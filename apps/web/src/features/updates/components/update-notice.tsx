'use client';

import { useState } from 'react';

import { Icons } from '@/components/icons';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { useAvailableUpdate } from '../hooks/use-available-update';

const REPOSITORY_URL = 'https://github.com/victorcastro/aptum';
const LINK_CLASS = 'text-foreground font-medium underline underline-offset-3';
const CODE_CLASS = 'bg-muted rounded px-1 py-0.5 font-mono text-xs';

export function UpdateNotice() {
  const version = useAvailableUpdate();
  const [open, setOpen] = useState(false);
  if (!version) return null;
  const title = `Version ${version} available`;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton tooltip={title} aria-label={title} onClick={() => setOpen(true)}>
        <Icons.download aria-hidden />
        <span>{title}</span>
      </SidebarMenuButton>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              You have version {process.env.NEXT_PUBLIC_APP_VERSION}.{' '}
              <a
                href={`${REPOSITORY_URL}/releases/tag/v${version}`}
                target='_blank'
                rel='noopener noreferrer'
              >
                See what is new
              </a>
            </DialogDescription>
          </DialogHeader>
          <p>
            <strong className='font-medium'>Make a backup first.</strong> The{' '}
            <a
              href={`${REPOSITORY_URL}#advanced`}
              target='_blank'
              rel='noopener noreferrer'
              className={LINK_CLASS}
            >
              guide
            </a>{' '}
            explains how, under “Back up”.
          </p>
          <section aria-labelledby='update-dokploy' className='grid gap-2'>
            <h3 id='update-dokploy' className='font-medium'>
              With Dokploy
            </h3>
            <ol className='text-muted-foreground list-decimal space-y-1 ps-5'>
              <li>Open the Aptum service and its Environment tab.</li>
              <li>
                Change the version to <code className={CODE_CLASS}>APTUM_VERSION={version}</code>
              </li>
              <li>Save and press Deploy.</li>
            </ol>
          </section>
          <section aria-labelledby='update-docker' className='grid gap-2'>
            <h3 id='update-docker' className='font-medium'>
              On your computer, with Docker
            </h3>
            <p className='text-muted-foreground'>
              In the folder of <code className={CODE_CLASS}>compose.yml</code>, run these commands.
              If you set <code className={CODE_CLASS}>APTUM_VERSION</code> yourself, change it
              first.
            </p>
            <pre className='bg-muted overflow-x-auto rounded-md p-3 font-mono text-xs'>
              {'docker compose pull\ndocker compose up -d'}
            </pre>
          </section>
        </DialogContent>
      </Dialog>
    </SidebarMenuItem>
  );
}
