import type { NavItem } from '@/types';

export function findActiveNavItem(
  items: NavItem[],
  pathname: string,
  searchParams: Pick<URLSearchParams, 'get'>
): NavItem | undefined {
  const onPage = items.filter((item) => item.url.split('?')[0] === pathname);
  const exact = onPage.find((item) =>
    [...new URLSearchParams(item.url.split('?')[1])].every(
      ([key, value]) => searchParams.get(key) === value
    )
  );
  return exact ?? onPage[0];
}
