import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

import { bindAccount } from '@/lib/auth/account-binding';
import { bindProfile } from '@/lib/profile/profile-binding';
import { cvId } from './fixtures';

vi.mock('@/features/auth/lib/session-client', () => ({
  endSession: vi.fn(async () => undefined),
  signIn: vi.fn(),
  leaveForPasswordChange: vi.fn(),
  leaveForSetup: vi.fn(),
  leaveForUnavailable: vi.fn(),
  reloadForAccountChange: vi.fn(),
  reloadForProfileChange: vi.fn(),
  accountChangedOnThisLoad: vi.fn(() => false)
}));

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.scrollIntoView ??= () => {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.getAnimations ??= () => [];
document.elementFromPoint ??= () => null;
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false
})) as typeof window.matchMedia;

beforeEach(() => {
  bindAccount(1);
  bindProfile(cvId(1));
});
afterEach(() => cleanup());
