export function gaId(): string {
  return typeof document === 'undefined' ? '' : (document.documentElement.dataset.gaId ?? '');
}

export const CONSENT_STORAGE_KEY = 'aptum-analytics-consent';

export type AnalyticsConsent = 'granted' | 'denied';

type EventParams = Record<string, string | number | boolean>;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

const listeners = new Set<() => void>();

export function readConsent(): AnalyticsConsent | null {
  try {
    const value = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return null;
  }
}

export function subscribeConsent(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setConsent(consent: AnalyticsConsent) {
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, consent);
  } catch {}
  window.gtag?.('consent', 'update', { analytics_storage: consent });
  for (const listener of listeners) listener();
}

export function trackEvent(name: string, params: EventParams = {}) {
  if (!gaId()) return;
  window.gtag?.('event', name, params);
}

export function gaBootstrapScript(measurementId: string): string {
  return `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
var stored = null;
try { stored = localStorage.getItem('${CONSENT_STORAGE_KEY}'); } catch (_) {}
gtag('consent', 'default', {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: stored === 'granted' ? 'granted' : 'denied'
});
gtag('js', new Date());
gtag('config', '${measurementId}');
`;
}
