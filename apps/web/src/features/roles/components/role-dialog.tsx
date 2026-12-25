'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useController, useForm, type Control } from 'react-hook-form';
import { toast } from 'sonner';

import { TextField, TextareaField } from '@/components/forms/form-fields';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { FieldError, FieldLegend, FieldSet } from '@/components/ui/field';
import { LoadingButton } from '@/components/ui/loading-button';
import { Skeleton } from '@/components/ui/skeleton';
import { SectionLoadError } from '@/components/section/section-table';
import { usePermissions } from '@/features/auth/hooks/use-current-user';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { errorMessage } from '@/lib/api/errors';
import { useListPermissions } from '@/lib/api/generated/endpoints/admin/admin';
import type {
  AptumApiModulesRolesSchemasRoleUpdate,
  Permission,
  PermissionRead,
  RoleRead
} from '@/lib/api/generated/models';
import { canTogglePermission, roleEditBlock } from '../lib/role-policy';
import { roleSchema, type RoleInput, type RoleValues } from '../schemas/role';

interface PermissionChecklistProps {
  control: Control<RoleInput, unknown, RoleValues>;
  catalog: PermissionRead[];
  readOnly: boolean;
  isToggleable: (code: string) => boolean;
}

function PermissionChecklist({
  control,
  catalog,
  readOnly,
  isToggleable
}: PermissionChecklistProps) {
  const id = useId();
  const { field, fieldState } = useController({ control, name: 'permissions' });
  const selected = new Set(field.value);

  const toggle = (code: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(code);
    else next.delete(code);
    field.onChange(catalog.map((item) => item.code).filter((item) => next.has(item)));
  };

  return (
    <FieldSet>
      <FieldLegend variant='label'>Permissions</FieldLegend>
      <ul className='flex flex-col gap-3'>
        {catalog.map((permission) => {
          const checkboxId = `${id}-${permission.code}`;
          const locked = readOnly || !isToggleable(permission.code);
          return (
            <li key={permission.code} className='flex items-start gap-3'>
              <Checkbox
                id={checkboxId}
                className='mt-0.5'
                checked={selected.has(permission.code)}
                onCheckedChange={(checked) => toggle(permission.code, checked === true)}
                disabled={locked}
                title={!readOnly && locked ? 'You can only grant permissions you have' : undefined}
              />
              <label htmlFor={checkboxId} className='flex flex-col gap-0.5 text-sm'>
                <span>{permission.description}</span>
                <code className='text-muted-foreground text-xs'>{permission.code}</code>
              </label>
            </li>
          );
        })}
      </ul>
      <FieldError errors={[fieldState.error]} />
    </FieldSet>
  );
}

function changedFields(role: RoleRead, values: RoleValues): AptumApiModulesRolesSchemasRoleUpdate {
  const body: AptumApiModulesRolesSchemasRoleUpdate = {};
  if (values.name !== role.name) body.name = values.name;
  if (values.description !== role.description) body.description = values.description;
  const before = role.permissions.toSorted().join(',');
  const after = values.permissions.toSorted().join(',');
  if (before !== after) body.permissions = values.permissions as Permission[];
  return body;
}

interface RoleDialogProps {
  role?: RoleRead;
  onClose: () => void;
  onSave: (values: RoleValues, changes: AptumApiModulesRolesSchemasRoleUpdate) => Promise<RoleRead>;
}

export function RoleDialog({ role, onClose, onSave }: RoleDialogProps) {
  const { user: me } = usePermissions();
  const permissions = useListPermissions();
  const block = role ? roleEditBlock(me, role) : null;
  const readOnly = block !== null;

  const form = useForm<RoleInput, unknown, RoleValues>({
    resolver: zodResolver(roleSchema),
    defaultValues: {
      name: role?.name ?? '',
      description: role?.description ?? '',
      permissions: role?.permissions ?? []
    }
  });
  useUnsavedChanges(form.formState.isDirty);

  const onSubmit = form.handleSubmit(async (values) => {
    const changes = role ? changedFields(role, values) : {};
    if (role && Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    try {
      const saved = await onSave(values, changes);
      toast.success(role ? `${saved.name} updated` : `${saved.name} created`);
      onClose();
    } catch (error) {
      toast.error(
        errorMessage(error, role ? 'Could not update the role' : 'Could not create the role')
      );
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            {role ? role.name : 'New role'}
            {role?.is_system && <Badge variant='secondary'>System</Badge>}
          </DialogTitle>
          <DialogDescription>
            {block ?? 'A role is a named set of permissions. Users get exactly one role.'}
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(event) => void onSubmit(event)} className='flex flex-col gap-4'>
          <TextField
            control={form.control}
            name='name'
            label='Name'
            required
            disabled={readOnly || role?.is_system}
            description={
              role?.is_system
                ? 'System roles cannot be renamed.'
                : 'Lowercase letters, digits and _'
            }
            maxLength={32}
          />
          <TextareaField
            control={form.control}
            name='description'
            label='Description'
            rows={2}
            disabled={readOnly}
          />
          {permissions.isPending && <Skeleton aria-label='Loading' className='h-40 w-full' />}
          {permissions.isError && (
            <SectionLoadError
              error={permissions.error}
              onRetry={() => void permissions.refetch()}
            />
          )}
          {permissions.data && (
            <PermissionChecklist
              control={form.control}
              catalog={permissions.data}
              readOnly={readOnly}
              isToggleable={(code) => canTogglePermission(me, code)}
            />
          )}
          <DialogFooter>
            <Button type='button' variant='outline' onClick={onClose}>
              {readOnly ? 'Close' : 'Cancel'}
            </Button>
            {!readOnly && (
              <LoadingButton type='submit' loading={form.formState.isSubmitting}>
                {role ? 'Save changes' : 'Create role'}
              </LoadingButton>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
