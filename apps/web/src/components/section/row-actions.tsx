'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';

import { Icons } from '@/components/icons';
import { AlertModal } from '@/components/modal/alert-modal';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import { useInvalidateCurrentCv } from '@/features/cvs/hooks/use-current-cv';
import { errorMessage } from '@/lib/api/errors';

interface RowActionsProps {
  noun: string;
  label: string;
  onDelete: () => Promise<unknown>;
  renderEdit: (onOpenChange: (open: boolean) => void) => React.ReactNode;
  children?: React.ReactNode;
  compact?: boolean;
  editInView?: boolean;
}

export function RowActions({
  noun,
  label,
  onDelete,
  renderEdit,
  children,
  compact = false,
  editInView = false
}: RowActionsProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const invalidateCurrentCv = useInvalidateCurrentCv();

  const remove = useMutation({
    mutationFn: onDelete,
    onSuccess: async () => {
      await invalidateCurrentCv();
      toast.success(`${noun[0].toUpperCase()}${noun.slice(1)} deleted`);
      setDeleteOpen(false);
    },
    onError: (error) => toast.error(errorMessage(error, `Could not delete the ${noun}`))
  });

  return (
    <>
      <AlertModal
        isOpen={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        title={`Delete this ${noun}?`}
        description={`“${label}” will be removed from your CV. This cannot be undone.`}
        confirmLabel='Delete'
      />
      {editOpen && renderEdit(setEditOpen)}
      {editInView && (
        <Button
          variant='ghost'
          size={compact ? 'icon-xs' : 'icon'}
          aria-label={`Edit ${label}`}
          onClick={() => setEditOpen(true)}
        >
          <Icons.edit />
        </Button>
      )}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          render={<Button variant='ghost' size={compact ? 'icon-xs' : 'icon'} />}
        >
          <span className='sr-only'>Open actions for {label}</span>
          <Icons.ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end'>
          <DropdownMenuGroup>
            {children}
            {!editInView && (
              <DropdownMenuItem onClick={() => setEditOpen(true)}>
                <Icons.edit className='mr-2 h-4 w-4' /> Edit
              </DropdownMenuItem>
            )}
            <DropdownMenuItem variant='destructive' onClick={() => setDeleteOpen(true)}>
              <Icons.trash className='mr-2 h-4 w-4' /> Delete
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
