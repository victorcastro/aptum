'use client';

import { aiStatus, type AiStatus } from '../lib/ai-status';
import { useFreshAiSettings } from './use-fresh-ai-settings';

export interface AiAccess {
  status: AiStatus;
  canUseAi: boolean;
}

export function useAiAccess(): AiAccess {
  const { data, isError } = useFreshAiSettings();
  const status = data ? aiStatus(data) : isError ? 'unknown' : 'loading';
  return { status, canUseAi: status === 'ready' || status === 'unknown' };
}
