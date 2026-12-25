'use client';

import { useSyncExternalStore } from 'react';

import { AlertModal } from '@/components/modal/alert-modal';
import {
  getPendingAccountChange,
  resolvePendingAccountChange,
  subscribePendingAccountChange
} from '../lib/account-change-guard';

export function AccountChangeGuard() {
  const pending = useSyncExternalStore(
    subscribePendingAccountChange,
    getPendingAccountChange,
    () => null
  );

  return (
    <AlertModal
      isOpen={pending !== null}
      onClose={() => resolvePendingAccountChange(false)}
      onConfirm={() => resolvePendingAccountChange(true)}
      loading={false}
      title='Unsaved changes'
      description={pending?.description ?? ''}
      confirmLabel={pending?.confirmLabel ?? 'Continue anyway'}
    />
  );
}
