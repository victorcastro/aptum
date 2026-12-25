import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CONSENT_STORAGE_KEY } from '@/lib/analytics';
import { CookieConsentBanner } from './cookie-consent-banner';

describe('CookieConsentBanner', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    delete document.documentElement.dataset.gaId;
  });

  it('is hidden when analytics is off', () => {
    delete document.documentElement.dataset.gaId;
    render(<CookieConsentBanner />);
    expect(screen.queryByRole('region', { name: 'Cookie consent' })).toBeNull();
  });

  it('asks once and remembers an acceptance', async () => {
    document.documentElement.dataset.gaId = 'G-TEST';
    render(<CookieConsentBanner />);
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe('granted');
    expect(screen.queryByRole('region', { name: 'Cookie consent' })).toBeNull();
  });

  it('remembers a rejection', async () => {
    document.documentElement.dataset.gaId = 'G-TEST';
    render(<CookieConsentBanner />);
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBe('denied');
    expect(screen.queryByRole('region', { name: 'Cookie consent' })).toBeNull();
  });

  it('stays hidden after a choice was made', () => {
    document.documentElement.dataset.gaId = 'G-TEST';
    window.localStorage.setItem(CONSENT_STORAGE_KEY, 'denied');
    render(<CookieConsentBanner />);
    expect(screen.queryByRole('region', { name: 'Cookie consent' })).toBeNull();
  });
});
