'use client';

import { useEffect } from 'react';

import { getBoundCv } from '@/lib/cvs/cv-binding';

export function CvAddressGuard({ id }: { id: string }) {
  useEffect(() => {
    const bound = getBoundCv();
    if (bound !== null && bound !== id) window.location.reload();
  }, [id]);
  return null;
}
