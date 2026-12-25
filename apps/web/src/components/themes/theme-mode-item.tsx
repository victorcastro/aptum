'use client';

import { useTheme } from 'next-themes';

import { Icons } from '@/components/icons';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { startThemeTransition } from '@/lib/theme-transition';

export function ThemeModeItem() {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  return (
    <DropdownMenuItem
      closeOnClick={false}
      onClick={(event) => startThemeTransition(() => setTheme(isDark ? 'light' : 'dark'), event)}
    >
      <Icons.brightness aria-hidden />
      {isDark ? 'Light mode' : 'Dark mode'}
    </DropdownMenuItem>
  );
}
