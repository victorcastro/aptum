'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { errorMessage } from '@/lib/api/errors';
import { changeRole, setActive } from '@/lib/api/generated/endpoints/admin/admin';
import type { AdminUserRead, CurrentUserRead, RoleRead } from '@/lib/api/generated/models';
import { roleAssignBlock, userManageBlock } from '@/features/roles/lib/role-policy';
import { useAfterUserChange } from '../hooks/use-after-user-change';

interface UserAccessCellProps {
  user: AdminUserRead;
  editable: boolean;
  isSelf: boolean;
}

interface UserRoleCellProps extends UserAccessCellProps {
  me: CurrentUserRead | undefined;
  roles: RoleRead[];
}

export function UserRoleCell({ user, editable, isSelf, me, roles }: UserRoleCellProps) {
  const afterChange = useAfterUserChange();
  const change = useMutation({
    mutationFn: (role: string) => changeRole(user.id, { role }),
    onSuccess: (saved) => toast.success(`${saved.email} is now ${saved.role}`),
    onError: (error) => toast.error(errorMessage(error, 'Could not change the role')),
    onSettled: () => afterChange()
  });

  if (!editable) return <Badge variant='outline'>{user.role}</Badge>;

  const items = roles.map((role) => ({ value: role.name, label: role.name }));
  if (!roles.some((role) => role.name === user.role)) {
    items.unshift({ value: user.role, label: user.role });
  }
  const block = isSelf
    ? 'You cannot change your own role'
    : userManageBlock(
        me,
        roles.find((role) => role.name === user.role)
      );

  return (
    <Select
      items={items}
      value={user.role}
      onValueChange={(next) => {
        if (next && next !== user.role) change.mutate(next);
      }}
      disabled={block !== null || change.isPending}
    >
      <SelectTrigger
        size='sm'
        aria-label={`Role of ${user.email}`}
        title={block ?? undefined}
        className='w-40'
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        <SelectGroup>
          {roles.map((role) => {
            const assignBlock = roleAssignBlock(me, role);
            return (
              <SelectItem
                key={role.id}
                value={role.name}
                disabled={assignBlock !== null}
                title={assignBlock ?? undefined}
              >
                {role.name}
              </SelectItem>
            );
          })}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

export function UserActiveCell({ user, editable, isSelf }: UserAccessCellProps) {
  const afterChange = useAfterUserChange();
  const toggle = useMutation({
    mutationFn: (isActive: boolean) => setActive(user.id, { is_active: isActive }),
    onSuccess: (saved) =>
      toast.success(`${saved.email} ${saved.is_active ? 'activated' : 'deactivated'}`),
    onError: (error) => toast.error(errorMessage(error, 'Could not change the account status')),
    onSettled: () => afterChange()
  });

  const badge = (
    <Badge variant={user.is_active ? 'secondary' : 'destructive'}>
      {user.is_active ? 'Active' : 'Inactive'}
    </Badge>
  );
  if (!editable) return badge;

  return (
    <div className='flex items-center gap-2'>
      <Switch
        size='sm'
        checked={user.is_active}
        disabled={isSelf || toggle.isPending}
        onCheckedChange={(next) => toggle.mutate(next)}
        aria-label={`${user.is_active ? 'Deactivate' : 'Activate'} ${user.email}`}
        title={isSelf ? 'You cannot deactivate your own account' : undefined}
      />
      {badge}
    </div>
  );
}
