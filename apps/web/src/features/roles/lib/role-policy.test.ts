import { describe, expect, it } from 'vitest';

import type { RoleRead } from '@/lib/api/generated/models';
import { adminFixture, moderatorFixture } from '@/test/fixtures';
import {
  canTogglePermission,
  roleAssignBlock,
  roleDeleteBlock,
  roleEditBlock,
  userManageBlock
} from './role-policy';

const role = (overrides: Partial<RoleRead>): RoleRead => ({
  id: 1,
  name: 'auditor',
  description: '',
  is_system: false,
  permissions: ['audit:read'],
  users_count: 0,
  ...overrides
});

const roleManager = {
  role: 'role_manager',
  permissions: ['role:read', 'role:manage', 'audit:read']
};

describe('roleEditBlock', () => {
  it('keeps the admin role read-only, even for an admin', () => {
    expect(roleEditBlock(adminFixture, role({ name: 'admin', is_system: true }))).not.toBeNull();
  });

  it('leaves system roles to admins', () => {
    const system = role({ name: 'user', is_system: true, permissions: [] });
    expect(roleEditBlock(adminFixture, system)).toBeNull();
    expect(roleEditBlock(roleManager, system)).toBe('Only an admin can edit a system role');
  });

  it('is read-only without role:manage', () => {
    expect(roleEditBlock(moderatorFixture, role({}))).not.toBeNull();
  });

  it('blocks a custom role holding permissions the caller lacks', () => {
    expect(roleEditBlock(roleManager, role({}))).toBeNull();
    expect(roleEditBlock(roleManager, role({ permissions: ['company:merge'] }))).toBe(
      'This role holds permissions you do not have'
    );
  });
});

describe('roleDeleteBlock', () => {
  it('never deletes system roles or roles still assigned', () => {
    expect(roleDeleteBlock(adminFixture, role({ is_system: true }))).toBe(
      'System roles cannot be deleted'
    );
    expect(roleDeleteBlock(adminFixture, role({ users_count: 2 }))).toMatch(/2 user\(s\)/);
    expect(roleDeleteBlock(adminFixture, role({}))).toBeNull();
  });
});

describe('granting', () => {
  it('only toggles permissions the caller holds', () => {
    expect(canTogglePermission(roleManager, 'audit:read')).toBe(true);
    expect(canTogglePermission(roleManager, 'company:merge')).toBe(false);
  });

  it('only lets an admin hand out the admin role', () => {
    const admin = role({ name: 'admin', is_system: true, permissions: adminFixture.permissions });
    expect(roleAssignBlock(adminFixture, admin)).toBeNull();
    expect(roleAssignBlock({ ...adminFixture, role: 'super' }, admin)).not.toBeNull();
    expect(roleAssignBlock(roleManager, role({}))).toBeNull();
    expect(roleAssignBlock(roleManager, role({ permissions: ['company:merge'] }))).not.toBeNull();
  });

  it('protects users holding more than the caller', () => {
    expect(userManageBlock(roleManager, role({ permissions: ['company:merge'] }))).not.toBeNull();
    expect(userManageBlock(roleManager, role({}))).toBeNull();
    expect(userManageBlock(roleManager, undefined)).toBeNull();
  });
});
