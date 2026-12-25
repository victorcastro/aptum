'use client';

import { useEffect } from 'react';
import { toast } from 'sonner';

import { getBoundAccount } from '@/lib/auth/account-binding';
import { LOGIN_PATH } from '@/lib/auth/constants';
import { resetProfileBinding } from '@/lib/profile/profile-binding';
import { AccountChangeGuard } from './account-change-guard';
import {
  reloadForAccountChange,
  subscribeToAccountChanges,
  takeAccountNotice
} from '../lib/session-client';

export function SessionSync() {
  useEffect(() => {
    const notice = takeAccountNotice();
    if (!notice) return;
    const [title, description] = notice.split('\n');
    const prefix = 'Switched to ';
    const heading =
      description && title.startsWith(prefix)
        ? () => (
            <>
              {prefix}
              <span className='text-primary font-semibold'>{title.slice(prefix.length)}</span>
            </>
          )
        : title;
    toast.info(heading, description ? { description } : undefined);
  }, []);

  useEffect(
    () =>
      subscribeToAccountChanges((message) => {
        if (message.type === 'signed-out') {
          resetProfileBinding();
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
