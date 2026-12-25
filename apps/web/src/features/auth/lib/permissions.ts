import { Permission, type CurrentUserRead } from '@/lib/api/generated/models';

export { Permission };

export const PERMISSIONS: readonly Permission[] = Object.values(Permission);

type PermissionHolder = Pick<CurrentUserRead, 'permissions'> | null | undefined;

export function can(user: PermissionHolder, permission: Permission): boolean {
  return user?.permissions.includes(permission) ?? false;
}

export function canAny(user: PermissionHolder, permissions: readonly Permission[]): boolean {
  return permissions.some((permission) => can(user, permission));
}

export function missingPermissions(user: PermissionHolder, codes: readonly string[]): string[] {
  const held = new Set(user?.permissions ?? []);
  return codes.filter((code) => !held.has(code));
}

export function holdsAll(user: PermissionHolder, codes: readonly string[]): boolean {
  return missingPermissions(user, codes).length === 0;
}
