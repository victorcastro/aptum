'use client';

import { useEffect } from 'react';

import { getBoundProfile } from '@/lib/profile/profile-binding';

export function CvAddressGuard({ id }: { id: string }) {
  useEffect(() => {
    const bound = getBoundProfile();
    if (bound !== null && bound !== id) window.location.reload();
  }, [id]);
  return null;
}
