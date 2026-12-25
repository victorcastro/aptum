'use client';

import { useSyncExternalStore } from 'react';

import { readConsent, subscribeConsent, type AnalyticsConsent } from '@/lib/analytics';

export function useAnalyticsConsent(): AnalyticsConsent | null | undefined {
  return useSyncExternalStore(subscribeConsent, readConsent, () => undefined);
}
