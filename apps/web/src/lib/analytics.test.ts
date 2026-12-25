import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CONSENT_STORAGE_KEY,
  gaBootstrapScript,
  readConsent,
  setConsent,
  trackEvent
} from './analytics';

describe('analytics', () => {
  const gtag = vi.fn();

  beforeEach(() => {
    window.localStorage.clear();
    gtag.mockReset();
    window.gtag = gtag;
  });

  afterEach(() => {
    delete document.documentElement.dataset.gaId;
    delete window.gtag;
  });

  it('sends no event when no measurement ID is set', () => {
    delete document.documentElement.dataset.gaId;
    trackEvent('cv_download', { format: 'pdf' });
    expect(gtag).not.toHaveBeenCalled();
  });

  it('sends events when a measurement ID is set', () => {
    document.documentElement.dataset.gaId = 'G-TEST';
    trackEvent('cv_download', { format: 'pdf' });
    expect(gtag).toHaveBeenCalledWith('event', 'cv_download', { format: 'pdf' });
  });

  it('remembers the choice and updates the consent of the Google tag', () => {
    expect(readConsent()).toBeNull();
    setConsent('granted');
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe('granted');
    expect(readConsent()).toBe('granted');
    expect(gtag).toHaveBeenCalledWith('consent', 'update', { analytics_storage: 'granted' });
    setConsent('denied');
    expect(readConsent()).toBe('denied');
  });

  it('denies storage by default and grants analytics only after a stored acceptance', () => {
    const script = gaBootstrapScript('G-TEST');
    expect(script).toContain("ad_storage: 'denied'");
    expect(script).toContain("ad_user_data: 'denied'");
    expect(script).toContain("ad_personalization: 'denied'");
    expect(script).toContain("analytics_storage: stored === 'granted' ? 'granted' : 'denied'");
    expect(script.indexOf("'consent', 'default'")).toBeLessThan(script.indexOf("'config'"));
    expect(script).toContain("gtag('config', 'G-TEST')");
  });
});
