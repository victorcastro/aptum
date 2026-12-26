'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { Icons } from '@/components/icons';
import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar
} from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { CVS_PATH, cvNavItem } from '@/config/nav-config';
import { guardCvChange } from '@/features/auth/lib/account-change-guard';
import { HOME_PATH } from '@/lib/auth/constants';
import { MAX_CVS } from '@/lib/cvs/constants';
import { cvPath } from '@/lib/cvs/paths';
import { useCvs } from '../hooks/use-cvs';
import { switchCv } from '../lib/switch-cv';
import { CvFormDialog } from './cv-form-dialog';

export function CvNavGroup() {
  const { list, cvs, current, canCreate, isFull, visible, isPending } = useCvs();
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const renaming = cvs.find((cv) => cv.id === renamingId);

  const currentPath = current ? cvPath(current.id) : HOME_PATH;
  const onCurrent = pathname === currentPath;
  const inCurrent = onCurrent || pathname.startsWith(`${currentPath}/`);
  const items = (visible && list.data) || (current ? [current] : []);

  return (
    <SidebarGroup className='py-0'>
      <SidebarGroupLabel>My CVs</SidebarGroupLabel>
      {visible && (
        <SidebarGroupAction
          className='top-1.5'
          title='Manage CVs'
          render={
            <Link href={CVS_PATH} aria-label='Manage CVs' onClick={() => setOpenMobile(false)} />
          }
        >
          <Icons.settings aria-hidden />
        </SidebarGroupAction>
      )}
      <SidebarMenu>
        {isPending && (
          <SidebarMenuItem>
            <Skeleton aria-label='Loading CVs' className='h-8 w-full' />
          </SidebarMenuItem>
        )}
        {!isPending && !current && (
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={cvNavItem.title}
              isActive={pathname === HOME_PATH}
              render={
                <Link
                  href={HOME_PATH}
                  aria-label={cvNavItem.title}
                  onClick={() => setOpenMobile(false)}
                />
              }
            >
              <Icons.cv aria-hidden />
              <span>{cvNavItem.title}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        )}
        {!isPending &&
          current &&
          items.map((cv) => (
            <SidebarMenuItem key={cv.id}>
              {cv.id === current.id ? (
                <SidebarMenuButton
                  tooltip={cv.name}
                  isActive={inCurrent}
                  className='font-medium'
                  render={
                    <Link
                      href={currentPath}
                      aria-label={cv.name}
                      aria-current={onCurrent ? 'page' : inCurrent ? 'true' : undefined}
                      onClick={() => setOpenMobile(false)}
                    />
                  }
                >
                  <Icons.cv aria-hidden />
                  <span>{cv.name}</span>
                </SidebarMenuButton>
              ) : (
                <SidebarMenuButton
                  tooltip={cv.name}
                  aria-label={`Switch to ${cv.name}`}
                  onClick={() => switchCv(cv)}
                >
                  <Icons.cv aria-hidden />
                  <span>{cv.name}</span>
                </SidebarMenuButton>
              )}
              {visible && list.data && (
                <SidebarMenuAction
                  title='Rename'
                  aria-label={`Rename ${cv.name}`}
                  onClick={() => setRenamingId(cv.id)}
                >
                  <Icons.edit aria-hidden />
                </SidebarMenuAction>
              )}
            </SidebarMenuItem>
          ))}
        {visible && !list.data && list.isError && (
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip='Could not load your CVs. Try again'
              aria-label='Could not load your CVs. Try again'
              onClick={() => void list.refetch()}
            >
              <Icons.refresh aria-hidden />
              <span>Could not load. Try again</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        )}
        {!isPending && canCreate && (
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip='New CV'
              className='text-sidebar-foreground/70'
              render={<button type='button' aria-label='New CV' disabled={isFull || !list.data} />}
              onClick={() => guardCvChange(() => setCreating(true))}
            >
              <Icons.add aria-hidden />
              <span>New CV</span>
              {isFull && (
                <span className='ml-auto text-xs tabular-nums'>
                  {cvs.length}/{MAX_CVS}
                </span>
              )}
            </SidebarMenuButton>
          </SidebarMenuItem>
        )}
      </SidebarMenu>
      {creating && current && (
        <CvFormDialog cvs={cvs} currentId={current.id} onClose={() => setCreating(false)} />
      )}
      {renaming && <CvFormDialog cv={renaming} cvs={cvs} onClose={() => setRenamingId(null)} />}
    </SidebarGroup>
  );
}
