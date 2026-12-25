import { describe, expect, it } from 'vitest';

import { adminFixture, moderatorFixture, userFixture } from '@/test/fixtures';
import { PERMISSIONS, can, canAny } from './permissions';

describe('can', () => {
  it('denies everything to a plain user', () => {
    for (const permission of PERMISSIONS) expect(can(userFixture, permission)).toBe(false);
  });

  it('grants a moderator only the moderation permissions', () => {
    expect(can(moderatorFixture, 'company:update_any')).toBe(true);
    expect(can(moderatorFixture, 'user:list_read')).toBe(true);
    expect(can(moderatorFixture, 'company:merge')).toBe(false);
    expect(can(moderatorFixture, 'audit:read')).toBe(false);
  });

  it('grants an admin every permission', () => {
    for (const permission of PERMISSIONS) expect(can(adminFixture, permission)).toBe(true);
  });

  it('reads permissions, not the role name', () => {
    const relabeled = { ...userFixture, role: 'admin' };
    expect(can(relabeled, 'audit:read')).toBe(false);
    const granted = { ...userFixture, permissions: ['audit:read'] };
    expect(can(granted, 'audit:read')).toBe(true);
  });

  it('denies while the user is unknown', () => {
    expect(can(undefined, 'audit:read')).toBe(false);
    expect(can(null, 'audit:read')).toBe(false);
  });
});

describe('canAny', () => {
  it('passes when one of the permissions is granted', () => {
    expect(canAny(moderatorFixture, ['audit:read', 'user:list_read'])).toBe(true);
    expect(canAny(userFixture, ['audit:read', 'user:list_read'])).toBe(false);
  });
});
