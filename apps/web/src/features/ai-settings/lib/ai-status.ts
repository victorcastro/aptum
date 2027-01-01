import type { AiProvider, AiSettingsRead } from '@/lib/api/generated/models';

export type AiStatus = 'loading' | 'unknown' | 'missing' | 'off' | 'ready';

export function aiStatus({ provider, is_enabled: isEnabled }: AiSettingsRead) {
  if (!provider) return 'missing';
  return isEnabled ? 'ready' : 'off';
}

export const usableProvider = (settings: AiSettingsRead | undefined) =>
  settings?.is_enabled ? settings.provider : null;

export const AI_UNAVAILABLE = {
  missing: { text: 'You need your own API key to use AI.', action: 'Add API key' },
  off: { text: 'AI is turned off.', action: 'Turn on AI' }
} as const;

export type SavedConnection = AiSettingsRead & { provider: AiProvider; model: string };

export const hasConnection = (settings: AiSettingsRead): settings is SavedConnection =>
  settings.provider !== null && settings.model !== null;
