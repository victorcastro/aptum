'use client';
import { AlertModal } from '@/components/modal/alert-modal';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar
} from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { navGroups } from '@/config/nav-config';
import { useAdminNavGroups } from '@/features/admin/hooks/use-admin-nav';
import { AccountAvatar, AccountText } from '@/features/auth/components/account-identity';
import { CurrentAccountHeader } from '@/features/auth/components/account-menu-header';
import { useAccountName } from '@/features/auth/hooks/use-account-name';
import {
  useUnsavedChangesWarning,
  withWarning
} from '@/features/auth/hooks/use-unsaved-changes-warning';
import { endSession } from '@/features/auth/lib/session-client';
import { ProfileNavGroup } from '@/features/profiles/components/profile-nav-group';
import { CheckUpdatesItem } from '@/features/updates/components/check-updates-item';
import { UpdateNotice } from '@/features/updates/components/update-notice';
import { useCheckForUpdates } from '@/features/updates/hooks/use-check-for-updates';
import { useReadCurrentUser } from '@/lib/api/generated/endpoints/users/users';
import Link from 'next/link';
import { useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { NavGroup } from '@/types';
import { findActiveNavItem } from '@/lib/active-nav-item';
import { HOME_PATH } from '@/lib/auth/constants';
import { Icons } from '../icons';
import { ThemeModeItem } from '../themes/theme-mode-item';

function NavGroupMenu({
  group,
  pathname,
  onNavigate
}: {
  group: NavGroup;
  pathname: string;
  onNavigate: () => void;
}) {
  const searchParams = useSearchParams();
  const activeItem = findActiveNavItem(group.items, pathname, searchParams);
  return (
    <SidebarGroup className='py-0'>
      <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
      <SidebarMenu>
        {group.items.map((item) => {
          const Icon = item.icon ? Icons[item.icon] : Icons.logo;
          return (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                render={<Link href={item.url} aria-label={item.title} onClick={onNavigate} />}
                tooltip={item.title}
                isActive={item === activeItem}
              >
                <Icon />
                <span>{item.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}

export default function AppSidebar({ installationName }: { installationName: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const { setOpenMobile } = useSidebar();
  const { data: user } = useReadCurrentUser();
  const name = useAccountName();
  const adminGroups = useAdminNavGroups();
  const updates = useCheckForUpdates();
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const role = user && user.role !== 'user' ? user.role : undefined;
  const signOutWarning = useUnsavedChangesWarning(signOutOpen);

  const account = user ? (
    <>
      <AccountAvatar name={name} email={user.email} current />
      <AccountText name={name} email={user.email} />
    </>
  ) : (
    <Skeleton className='h-8 w-full' />
  );

  return (
    <Sidebar collapsible='icon'>
      <SidebarHeader className='group-data-[collapsible=icon]:pt-4'>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size='lg'
              render={<Link href={HOME_PATH} aria-label={installationName} />}
            >
              <div className='bg-primary text-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg'>
                <Icons.post className='size-4' />
              </div>
              <div className='grid flex-1 text-left text-sm leading-tight'>
                <span className='truncate font-semibold'>{installationName}</span>
                <span className='truncate text-xs'>CV builder</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className='overflow-x-hidden'>
        <ProfileNavGroup />
        {navGroups.map((group) => (
          <NavGroupMenu
            key={group.label}
            group={group}
            pathname={pathname}
            onNavigate={() => setOpenMobile(false)}
          />
        ))}
        {adminGroups.length > 0 && (
          <div className='mt-auto shrink-0 pt-6'>
            {adminGroups.map((group) => (
              <NavGroupMenu
                key={group.label}
                group={group}
                pathname={pathname}
                onNavigate={() => setOpenMobile(false)}
              />
            ))}
          </div>
        )}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <UpdateNotice />
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <SidebarMenuButton
                    size='lg'
                    className='data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground'
                  />
                }
              >
                {account}
                <Icons.chevronsDown className='ml-auto size-4' />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className='w-(--anchor-width) min-w-64 rounded-lg'
                side='bottom'
                align='end'
                sideOffset={4}
              >
                {user && (
                  <>
                    <CurrentAccountHeader name={name} email={user.email} role={role} />
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuGroup>
                  <DropdownMenuItem onClick={() => router.push('/dashboard/settings')}>
                    <Icons.settings aria-hidden />
                    Settings
                  </DropdownMenuItem>
                  <ThemeModeItem />
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem variant='destructive' onClick={() => setSignOutOpen(true)}>
                    <Icons.logout aria-hidden />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  {user?.role === 'admin' ? (
                    <CheckUpdatesItem
                      checking={updates.isPending}
                      onCheck={() => updates.mutate()}
                    />
                  ) : (
                    <DropdownMenuLabel className='text-muted-foreground flex items-center justify-end text-xs font-normal'>
                      <span className='tabular-nums'>v{process.env.NEXT_PUBLIC_APP_VERSION}</span>
                    </DropdownMenuLabel>
                  )}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <AlertModal
        isOpen={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        onConfirm={() => {
          setSigningOut(true);
          void endSession('signed-out');
        }}
        loading={signingOut}
        title={user ? `Sign out of ${user.email}?` : `Sign out of ${installationName}?`}
        description={withWarning(
          'You will need to sign in again to access your account.',
          signOutWarning
        )}
        confirmLabel='Sign out'
      />
      <SidebarRail />
    </Sidebar>
  );
}
