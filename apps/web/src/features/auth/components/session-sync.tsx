'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';

import { getBoundAccount } from '@/lib/auth/account-binding';
import { LOGIN_PATH } from '@/lib/auth/constants';
import { resetCvBinding } from '@/lib/cvs/cv-binding';
import { AccountChangeGuard } from './account-change-guard';
import {
  reloadForAccountChange,
  subscribeToAccountChanges,
  takeAccountNotice
} from '@/lib/auth/session-client';

export function SessionSync() {
  useEffect(() => {
    const notice = takeAccountNotice();
    if (!notice) return;
    const [title, description] = notice.split('\n');
    toast.info(title, description ? { description } : undefined);
  }, []);

  useEffect(
    () =>
      subscribeToAccountChanges((message) => {
        if (message.type === 'signed-out') {
          resetCvBinding();
          window.location.assign(LOGIN_PATH);
          return;
        }
        if (message.type === 'activated' && message.id !== getBoundAccount()) {
          reloadForAccountChange('The active account changed in another tab.');
        }
      }),
    []
  );

  return <AccountChangeGuard />;
}
