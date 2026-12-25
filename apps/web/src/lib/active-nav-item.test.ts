import { describe, expect, it } from 'vitest';

import {
  ADMIN_AUDIT_PATH,
  ADMIN_CATALOG_PATH,
  adminNavGroups,
  navGroups
} from '@/config/nav-config';
import { findActiveNavItem } from './active-nav-item';

const itemsOf = (label: string) =>
  [...navGroups, ...adminNavGroups].find((group) => group.label === label)?.items ?? [];

const activeTitle = (label: string, pathname: string, query = '') =>
  findActiveNavItem(itemsOf(label), pathname, new URLSearchParams(query))?.title;

describe('findActiveNavItem', () => {
  it('matches the catalog tab in the address', () => {
    expect(activeTitle('Content', ADMIN_CATALOG_PATH, 'tab=degrees')).toBe('Degrees');
  });

  it('falls back to the first entry the user can see', () => {
    expect(activeTitle('Content', ADMIN_CATALOG_PATH)).toBe('Companies');
    expect(activeTitle('Content', ADMIN_CATALOG_PATH, 'tab=unknown')).toBe('Companies');
    expect(activeTitle('Exports', '/dashboard/export')).toBe('PDF');
  });

  it('matches an address without a query', () => {
    expect(activeTitle('System', ADMIN_AUDIT_PATH, 'page=2')).toBe('Audit log');
  });

  it('matches nothing on another page', () => {
    expect(activeTitle('Content', ADMIN_AUDIT_PATH)).toBeUndefined();
  });
});
