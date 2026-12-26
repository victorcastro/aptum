'use client';
import { PROFILES_PATH, accountNavItems, cvNavItem, preferenceNavItems } from '@/config/nav-config';
import {
  KBarAnimator,
  KBarPortal,
  KBarPositioner,
  KBarProvider,
  KBarSearch,
  useRegisterActions
} from 'kbar';
import { useAdminNavItems } from '@/features/admin/hooks/use-admin-nav';
import { isEmptyCv } from '@/features/cv-profile/lib/empty-cv';
import { useProfiles } from '@/features/profiles/hooks/use-profiles';
import { cvExportPath } from '@/lib/profile/paths';
import { Kbd } from '@/components/ui/kbd';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import RenderResults from './render-result';
import useThemeSwitching from './use-theme-switching';

export default function KBar({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  const actions = useMemo(() => {
    const navigateTo = (url: string) => {
      router.push(url);
    };

    const allItems = [cvNavItem, ...preferenceNavItems, ...accountNavItems];

    return allItems.flatMap((navItem) => {
      const baseAction =
        navItem.url !== '#'
          ? {
              id: `${navItem.title.toLowerCase()}Action`,
              name: navItem.title,
              shortcut: navItem.shortcut,
              keywords: navItem.title.toLowerCase(),
              section: 'Navigation',
              subtitle: `Go to ${navItem.title}`,
              perform: () => navigateTo(navItem.url)
            }
          : null;

      const childActions =
        navItem.items?.map((childItem) => ({
          id: `${childItem.title.toLowerCase()}Action`,
          name: childItem.title,
          shortcut: childItem.shortcut,
          keywords: childItem.title.toLowerCase(),
          section: navItem.title,
          subtitle: `Go to ${childItem.title}`,
          perform: () => navigateTo(childItem.url)
        })) ?? [];

      return baseAction ? [baseAction, ...childActions] : childActions;
    });
  }, [router]);

  return (
    <KBarProvider actions={actions}>
      <KBarComponent>{children}</KBarComponent>
    </KBarProvider>
  );
}
function useAdminActions() {
  const router = useRouter();
  const items = useAdminNavItems();
  const actions = items.map((item) => ({
    id: `admin-${item.url}`,
    name: item.title,
    shortcut: item.shortcut,
    keywords: item.title.toLowerCase(),
    section: 'Administration',
    subtitle: `Go to ${item.title}`,
    perform: () => router.push(item.url)
  }));
  useRegisterActions(actions, [items.map((item) => item.url).join()]);
}

function useProfileActions() {
  const router = useRouter();
  const { visible, current } = useProfiles();
  const exportId = current && !isEmptyCv(current) ? current.id : undefined;
  const exportAction = exportId && {
    id: 'exportCvAction',
    name: 'Export CV',
    shortcut: ['g', 'o'],
    keywords: 'export download pdf word markdown',
    section: 'Navigation',
    subtitle: 'Download the current CV',
    perform: () => router.push(cvExportPath(exportId))
  };
  const manageAction = visible && {
    id: 'profilesAction',
    name: 'Manage CVs',
    keywords: 'cvs resumes switch manage',
    section: 'Navigation',
    subtitle: 'Go to My CVs',
    perform: () => router.push(PROFILES_PATH)
  };
  useRegisterActions(
    [exportAction, manageAction].filter((action) => !!action),
    [visible, exportId]
  );
}

const KBarComponent = ({ children }: { children: React.ReactNode }) => {
  useThemeSwitching();
  useAdminActions();
  useProfileActions();

  return (
    <>
      <KBarPortal>
        <KBarPositioner className='bg-black/10 supports-backdrop-filter:backdrop-blur-xs fixed inset-0 z-99999 flex items-start! justify-center p-4! pt-[14vh]!'>
          <KBarAnimator className='bg-popover text-popover-foreground ring-foreground/10 relative mx-auto w-full max-w-[600px] overflow-hidden rounded-xl shadow-lg ring-1'>
            <div className='bg-popover sticky top-0 z-10 border-b'>
              <KBarSearch className='placeholder:text-muted-foreground w-full border-none bg-transparent px-4 py-3.5 text-sm outline-hidden focus:ring-0 focus:outline-hidden' />
            </div>
            <div className='h-[400px]'>
              <RenderResults />
            </div>
            <div className='text-muted-foreground flex items-center gap-3 border-t px-3 py-2 text-xs'>
              <span className='flex items-center gap-1'>
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> navigate
              </span>
              <span className='flex items-center gap-1'>
                <Kbd>↵</Kbd> open
              </span>
              <span className='flex items-center gap-1'>
                <Kbd>esc</Kbd> close
              </span>
            </div>
          </KBarAnimator>
        </KBarPositioner>
      </KBarPortal>
      {children}
    </>
  );
};
