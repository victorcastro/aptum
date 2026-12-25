import { can, holdsAll } from '@/features/auth/lib/permissions';
import type { CurrentUserRead, RoleRead } from '@/lib/api/generated/models';

export const ADMIN_ROLE = 'admin';

type Me = Pick<CurrentUserRead, 'role' | 'permissions'> | null | undefined;
type RoleLike = Pick<RoleRead, 'name' | 'is_system' | 'permissions'>;

export const isAdmin = (me: Me) => me?.role === ADMIN_ROLE;

export function roleEditBlock(me: Me, role: RoleLike): string | null {
  if (role.name === ADMIN_ROLE) return 'The admin role always holds every permission';
  if (!can(me, 'role:manage')) return 'You can view roles but not change them';
  if (role.is_system && !isAdmin(me)) return 'Only an admin can edit a system role';
  if (!holdsAll(me, role.permissions)) return 'This role holds permissions you do not have';
  return null;
}

export function roleDeleteBlock(me: Me, role: Pick<RoleRead, keyof RoleLike | 'users_count'>) {
  if (role.is_system) return 'System roles cannot be deleted';
  if (!can(me, 'role:manage')) return 'You can view roles but not change them';
  if (!holdsAll(me, role.permissions)) return 'This role holds permissions you do not have';
  if (role.users_count > 0) {
    return `Assigned to ${role.users_count} user(s). Give them another role first`;
  }
  return null;
}

export function canTogglePermission(me: Me, code: string): boolean {
  return holdsAll(me, [code]);
}

export function roleAssignBlock(me: Me, role: RoleLike): string | null {
  if (role.name === ADMIN_ROLE) return isAdmin(me) ? null : 'Only an admin can grant this role';
  if (!holdsAll(me, role.permissions)) return 'This role holds permissions you do not have';
  return null;
}

export function userManageBlock(me: Me, target: RoleLike | undefined): string | null {
  if (!target) return null;
  if (target.name === ADMIN_ROLE && !isAdmin(me)) return 'Only an admin can manage an admin';
  if (!holdsAll(me, target.permissions)) {
    return 'This user holds permissions you do not have';
  }
  return null;
}
