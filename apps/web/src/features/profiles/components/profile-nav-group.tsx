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
import { PROFILES_PATH, cvNavItem } from '@/config/nav-config';
import { guardProfileChange } from '@/features/auth/lib/account-change-guard';
import { HOME_PATH } from '@/lib/auth/constants';
import { MAX_PROFILES } from '@/lib/profile/constants';
import { useProfiles } from '../hooks/use-profiles';
import { switchProfile } from '../lib/switch-profile';
import { ProfileFormDialog } from './profile-form-dialog';

export function ProfileNavGroup() {
  const { list, profiles, current, canCreate, isFull, visible, isPending } = useProfiles();
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const renaming = profiles.find((profile) => profile.id === renamingId);

  const onHome = pathname === HOME_PATH;
  const items = (visible && list.data) || (current ? [current] : []);

  return (
    <SidebarGroup className='py-0'>
      <SidebarGroupLabel>My Profiles</SidebarGroupLabel>
      {visible && (
        <SidebarGroupAction
          className='top-1.5'
          title='Manage profiles'
          render={
            <Link
              href={PROFILES_PATH}
              aria-label='Manage profiles'
              onClick={() => setOpenMobile(false)}
            />
          }
        >
          <Icons.settings aria-hidden />
        </SidebarGroupAction>
      )}
      <SidebarMenu>
        {isPending && (
          <SidebarMenuItem>
            <Skeleton aria-label='Loading profiles' className='h-8 w-full' />
          </SidebarMenuItem>
        )}
        {!isPending && !current && (
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip={cvNavItem.title}
              isActive={onHome}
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
          items.map((profile) => (
            <SidebarMenuItem key={profile.id}>
              {profile.id === current.id ? (
                <SidebarMenuButton
                  tooltip={profile.name}
                  isActive={onHome}
                  className='font-medium'
                  render={
                    <Link
                      href={HOME_PATH}
                      aria-label={`${profile.name}, current`}
                      aria-current={onHome ? 'page' : 'true'}
                      onClick={() => setOpenMobile(false)}
                    />
                  }
                >
                  <Icons.check aria-hidden className='text-primary' />
                  <span>{profile.name}</span>
                </SidebarMenuButton>
              ) : (
                <SidebarMenuButton
                  tooltip={profile.name}
                  aria-label={`Switch to ${profile.name}`}
                  onClick={() => switchProfile(profile)}
                >
                  <Icons.cv aria-hidden />
                  <span>{profile.name}</span>
                </SidebarMenuButton>
              )}
              {visible && list.data && (
                <SidebarMenuAction
                  title='Rename'
                  aria-label={`Rename ${profile.name}`}
                  onClick={() => setRenamingId(profile.id)}
                >
                  <Icons.edit aria-hidden />
                </SidebarMenuAction>
              )}
            </SidebarMenuItem>
          ))}
        {visible && !list.data && list.isError && (
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip='Could not load your profiles. Try again'
              aria-label='Could not load your profiles. Try again'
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
              tooltip='Add profile'
              className='text-sidebar-foreground/70'
              render={
                <button type='button' aria-label='Add profile' disabled={isFull || !list.data} />
              }
              onClick={() => guardProfileChange(() => setCreating(true))}
            >
              <Icons.add aria-hidden />
              <span>Add profile</span>
              {isFull && (
                <span className='ml-auto text-xs tabular-nums'>
                  {profiles.length}/{MAX_PROFILES}
                </span>
              )}
            </SidebarMenuButton>
          </SidebarMenuItem>
        )}
      </SidebarMenu>
      {creating && current && (
        <ProfileFormDialog
          profiles={profiles}
          currentId={current.id}
          onClose={() => setCreating(false)}
        />
      )}
      {renaming && (
        <ProfileFormDialog
          profile={renaming}
          profiles={profiles}
          onClose={() => setRenamingId(null)}
        />
      )}
    </SidebarGroup>
  );
}
